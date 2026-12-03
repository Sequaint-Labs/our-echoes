import "server-only"

import { createClient as createServiceSupabaseClient, type SupabaseClient } from "@supabase/supabase-js"
import {
  sendEmail,
  contentStatusChangedEmail,
  newCommentEmail,
  newHeartEmail,
} from "@/lib/email"
import { getSiteOrigin } from "@/lib/env/site-origin"
import {
  hasMemorialManagementRole,
  hasPlatformManagementRole,
} from "@/lib/authz/memberships"
import { buildNotificationViewUrl } from "./tenant-view-url.mjs"

type RelationValue<T> = T | T[] | null

const firstRelation = <T>(value: RelationValue<T>): T | null =>
  Array.isArray(value) ? value[0] ?? null : value

export const getNotificationServiceClient = (): SupabaseClient | null => {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceRoleKey) return null
  return createServiceSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })
}

async function lookupSiteNotificationHost(
  serviceClient: SupabaseClient,
  siteId: string | null | undefined,
): Promise<{ siteSlug: string | null; primaryCustomDomain: string | null }> {
  if (!siteId) return { siteSlug: null, primaryCustomDomain: null }

  const { data: siteData } = await serviceClient
    .from("sites")
    .select("slug")
    .eq("id", siteId)
    .maybeSingle()

  const siteSlug =
    typeof siteData?.slug === "string" && siteData.slug.trim() ? siteData.slug.trim() : null

  // Opportunistically prefer a verified primary custom domain (ECHO-20);
  // silently ignore if `site_domains` is not yet migrated.
  let primaryCustomDomain: string | null = null
  try {
    const { data: domainData, error: domainError } = await serviceClient
      .from("site_domains")
      .select("hostname")
      .eq("site_id", siteId)
      .eq("is_primary", true)
      .eq("status", "active")
      .maybeSingle()

    if (!domainError && typeof domainData?.hostname === "string" && domainData.hostname.trim()) {
      primaryCustomDomain = domainData.hostname.trim()
    }
  } catch {
    // Ignore when site_domains table is absent.
  }

  return { siteSlug, primaryCustomDomain }
}

export type NotificationDispatchResult =
  | { status: 200; body: Record<string, unknown> }
  | { status: 400 | 401 | 403 | 404 | 500; body: { error: string } }

export async function dispatchStatusChangeNotification(params: {
  serviceClient: SupabaseClient
  callerUserId: string
  contentType: "media" | "message" | "comment"
  contentId: string
  newStatus: "approved" | "rejected" | "pending"
  reason?: string | null
}): Promise<NotificationDispatchResult> {
  const { serviceClient, callerUserId, contentType, contentId, newStatus, reason } = params
  const table =
    contentType === "media" ? "media" : contentType === "message" ? "messages" : "comments"

  const { data: content, error } = await serviceClient
    .from(table)
    .select("*, profiles(full_name, email, email_notifications)")
    .eq("id", contentId)
    .single()

  if (error || !content) {
    console.error("[Notifications] Content not found:", error)
    return { status: 404, body: { error: "Content not found" } }
  }

  const contentSiteId = (content as { site_id?: string | null }).site_id ?? null
  const isPlatformManager = await hasPlatformManagementRole(serviceClient, callerUserId)
  const isMemorialManager =
    !isPlatformManager && contentSiteId
      ? await hasMemorialManagementRole(serviceClient, callerUserId, contentSiteId)
      : false

  if (!isPlatformManager && !isMemorialManager) {
    return { status: 403, body: { error: "Forbidden" } }
  }

  const profile = firstRelation(
    content.profiles as RelationValue<{
      full_name: string
      email: string
      email_notifications: boolean
    }>,
  )
  if (!profile?.email) {
    return { status: 200, body: { success: true, message: "No email to send to" } }
  }

  if (profile.email_notifications === false) {
    return { status: 200, body: { success: true, message: "User has disabled notifications" } }
  }

  const contentTitle =
    contentType === "comment"
      ? `${String(content.comment_text ?? "").substring(0, 50)}...`
      : String(content.title || "Untitled")

  const { siteSlug, primaryCustomDomain } = await lookupSiteNotificationHost(
    serviceClient,
    contentSiteId,
  )
  const fallbackSiteUrl = getSiteOrigin()

  let viewUrl: string | undefined
  if (newStatus === "approved" && (contentType === "media" || contentType === "message")) {
    viewUrl = buildNotificationViewUrl({
      siteSlug,
      primaryCustomDomain,
      fallbackSiteUrl,
      contentType,
      contentId,
    })
  }

  const displayType: "photo" | "video" | "message" | "comment" =
    contentType === "media"
      ? content.media_type === "video"
        ? "video"
        : "photo"
      : contentType

  const emailContent = contentStatusChangedEmail({
    userName: profile.full_name || "there",
    contentType: displayType,
    contentTitle,
    newStatus,
    reason,
    viewUrl,
  })

  const result = await sendEmail({
    to: profile.email,
    subject: emailContent.subject,
    html: emailContent.html,
    emailType: `status_${newStatus}`,
    relatedContentType: contentType,
    relatedContentId: contentId,
    recipientUserId: content.user_id,
    siteId: contentSiteId,
  })

  return { status: 200, body: { success: result.success } }
}

export async function dispatchNewCommentNotification(params: {
  serviceClient: SupabaseClient
  callerUserId: string
  contentType: "media" | "message"
  contentId: string
  commenterId: string
  commentText: string
}): Promise<NotificationDispatchResult> {
  const { serviceClient, callerUserId, contentType, contentId, commenterId, commentText } = params

  if (commenterId !== callerUserId) {
    return { status: 403, body: { error: "Forbidden" } }
  }

  const table = contentType === "media" ? "media" : "messages"
  const { data: content, error } = await serviceClient
    .from(table)
    .select("*, profiles(full_name, email, email_notifications)")
    .eq("id", contentId)
    .single()

  if (error || !content) {
    console.error("[Notifications] Content not found:", error)
    return { status: 404, body: { error: "Content not found" } }
  }

  const contentOwner = firstRelation(
    content.profiles as RelationValue<{
      full_name: string
      email: string
      email_notifications: boolean
    }>,
  )
  if (!contentOwner?.email) {
    return { status: 200, body: { success: true, message: "No email to send to" } }
  }

  if (contentOwner.email_notifications === false) {
    return { status: 200, body: { success: true, message: "User has disabled notifications" } }
  }

  const { data: commenter } = await serviceClient
    .from("profiles")
    .select("full_name")
    .eq("id", commenterId)
    .single()

  const contentSiteId = (content as { site_id?: string | null }).site_id ?? null
  const { siteSlug, primaryCustomDomain } = await lookupSiteNotificationHost(
    serviceClient,
    contentSiteId,
  )
  const fallbackSiteUrl = getSiteOrigin()

  const viewUrl = buildNotificationViewUrl({
    siteSlug,
    primaryCustomDomain,
    fallbackSiteUrl,
    contentType,
    contentId,
  })

  const displayType: "photo" | "video" | "message" =
    contentType === "media"
      ? content.media_type === "video"
        ? "video"
        : "photo"
      : "message"

  const emailContent = newCommentEmail({
    userName: contentOwner.full_name || "there",
    contentType: displayType,
    contentTitle: content.title || "Untitled",
    commenterName: commenter?.full_name || "Someone",
    commentText: commentText.substring(0, 500),
    viewUrl,
  })

  const result = await sendEmail({
    to: contentOwner.email,
    subject: emailContent.subject,
    html: emailContent.html,
    emailType: "new_comment",
    relatedContentType: contentType,
    relatedContentId: contentId,
    recipientUserId: content.user_id,
    siteId: contentSiteId,
  })

  return { status: 200, body: { success: result.success } }
}

export async function dispatchNewHeartNotification(params: {
  serviceClient: SupabaseClient
  callerUserId: string
  contentType: "media" | "message" | "comment"
  contentId: string
  hearterId: string
}): Promise<NotificationDispatchResult> {
  const { serviceClient, callerUserId, contentType, contentId, hearterId } = params

  if (hearterId !== callerUserId) {
    return { status: 403, body: { error: "Forbidden" } }
  }

  const table =
    contentType === "media" ? "media" : contentType === "message" ? "messages" : "comments"

  const { data: content, error } = await serviceClient
    .from(table)
    .select("*, profiles(id, full_name, email, email_notifications)")
    .eq("id", contentId)
    .single()

  if (error || !content) {
    console.error("[Notifications] Content not found:", error)
    return { status: 404, body: { error: "Content not found" } }
  }

  const contentOwner = firstRelation(
    content.profiles as RelationValue<{
      id: string
      full_name: string
      email: string
      email_notifications: boolean
    }>,
  )
  if (!contentOwner?.email) {
    return { status: 200, body: { success: true, message: "No email to send to" } }
  }

  if (contentOwner.id === hearterId) {
    return { status: 200, body: { success: true, message: "User hearted their own content" } }
  }

  if (contentOwner.email_notifications === false) {
    return { status: 200, body: { success: true, message: "User has disabled notifications" } }
  }

  const { data: hearter } = await serviceClient
    .from("profiles")
    .select("full_name")
    .eq("id", hearterId)
    .single()

  const contentSiteId = (content as { site_id?: string | null }).site_id ?? null
  const { siteSlug, primaryCustomDomain } = await lookupSiteNotificationHost(
    serviceClient,
    contentSiteId,
  )
  const fallbackSiteUrl = getSiteOrigin()

  const viewUrl = buildNotificationViewUrl({
    siteSlug,
    primaryCustomDomain,
    fallbackSiteUrl,
    contentType,
    contentId,
    includeItemQuery: contentType === "media",
  })

  const displayType: "photo" | "video" | "message" | "comment" =
    contentType === "media"
      ? content.media_type === "video"
        ? "video"
        : "photo"
      : contentType

  const contentTitle =
    contentType === "comment"
      ? `${String(content.comment_text ?? "").substring(0, 50)}...`
      : String(content.title || content.description?.substring(0, 50) || "Untitled")

  const emailContent = newHeartEmail({
    userName: contentOwner.full_name || "there",
    contentType: displayType,
    contentTitle,
    hearterName: hearter?.full_name || "Someone",
    viewUrl,
  })

  const result = await sendEmail({
    to: contentOwner.email,
    subject: emailContent.subject,
    html: emailContent.html,
    emailType: "new_heart",
    relatedContentType: contentType,
    relatedContentId: contentId,
    recipientUserId: contentOwner.id,
    siteId: contentSiteId,
  })

  return { status: 200, body: { success: result.success } }
}

export async function sendAuthenticatedNewHeartNotification(params: {
  callerUserId: string
  contentType: "media" | "message" | "comment"
  contentId: string
}): Promise<void> {
  const serviceClient = getNotificationServiceClient()
  if (!serviceClient) return
  await dispatchNewHeartNotification({
    serviceClient,
    callerUserId: params.callerUserId,
    contentType: params.contentType,
    contentId: params.contentId,
    hearterId: params.callerUserId,
  })
}
