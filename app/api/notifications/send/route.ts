import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import {
  sendEmail,
  contentStatusChangedEmail,
  newCommentEmail,
  newHeartEmail,
  adminFeedbackReceivedEmail,
} from "@/lib/email"
import type { SupabaseClient } from "@supabase/supabase-js"

// Use service role to bypass RLS for admin operations.
const getServiceClient = (): SupabaseClient | null => {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceRoleKey) return null
  return createClient(supabaseUrl, serviceRoleKey)
}

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://peter-nelson-memorial.vercel.app"

type RelationValue<T> = T | T[] | null

const firstRelation = <T>(value: RelationValue<T>): T | null =>
  Array.isArray(value) ? value[0] ?? null : value

interface NotificationRequest {
  type: "status_change" | "new_comment" | "new_heart" | "feedback_submitted"
  contentType?: "media" | "message" | "comment"
  contentId?: string
  newStatus?: "approved" | "rejected" | "pending"
  reason?: string | null
  // For comments and hearts
  commenterId?: string
  commentText?: string
  hearterId?: string
  // For feedback
  feedbackId?: string
}

export async function POST(request: Request) {
  try {
    const supabase = getServiceClient()
    if (!supabase) {
      console.warn("[Notifications API] Missing Supabase service credentials; skipping notification send")
      return NextResponse.json({
        success: false,
        skipped: true,
        reason: "missing_service_credentials",
      })
    }

    const body: NotificationRequest = await request.json()
    const {
      type,
      contentType,
      contentId,
      newStatus,
      reason,
      commenterId,
      commentText,
      hearterId,
      feedbackId,
    } = body

    if (type === "status_change" && newStatus && contentType && contentId) {
      return handleStatusChange(supabase, contentType, contentId, newStatus, reason)
    }

    if (
      type === "new_comment" &&
      (contentType === "media" || contentType === "message") &&
      contentId &&
      commenterId &&
      commentText
    ) {
      return handleNewComment(supabase, contentType, contentId, commenterId, commentText)
    }

    if (type === "new_heart" && contentType && contentId && hearterId) {
      return handleNewHeart(supabase, contentType, contentId, hearterId)
    }

    if (type === "feedback_submitted") {
      return handleFeedbackSubmitted(supabase, feedbackId)
    }

    return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  } catch (error) {
    console.error("[Notifications API] Error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

async function handleFeedbackSubmitted(supabase: SupabaseClient, feedbackId?: string) {
  // If feedbackId is provided, fetch that specific feedback
  // Otherwise, fetch the most recently submitted feedback (for cases where client can't read back the ID due to RLS)
  let feedbackQuery = supabase
    .from("feedback")
    .select("id, user_id, type, message, page_url, created_at, profiles(full_name, email)")
  
  if (feedbackId) {
    feedbackQuery = feedbackQuery.eq("id", feedbackId)
  } else {
    feedbackQuery = feedbackQuery.order("created_at", { ascending: false }).limit(1)
  }

  const { data: feedbackResult, error: feedbackError } = await feedbackQuery.single()
  const feedback = feedbackResult

  if (feedbackError || !feedback) {
    console.error("[Notifications] Feedback not found:", feedbackError)
    return NextResponse.json({ error: "Feedback not found" }, { status: 404 })
  }

  const { data: admins, error: adminsError } = await supabase
    .from("profiles")
    .select("id, full_name, email, email_notifications")
    .eq("is_admin", true)

  if (adminsError) {
    console.error("[Notifications] Failed to load admin recipients:", adminsError)
    return NextResponse.json({ error: "Failed to load admin recipients" }, { status: 500 })
  }

  const recipients = (admins || []).filter(
    (admin) => admin.email && admin.email_notifications !== false
  )

  if (recipients.length === 0) {
    return NextResponse.json({
      success: true,
      sent: 0,
      message: "No admin recipients with email notifications enabled",
    })
  }

  const submitter = firstRelation(
    feedback.profiles as RelationValue<{ full_name: string | null; email: string | null }>
  )
  const template = adminFeedbackReceivedEmail({
    feedbackType: feedback.type,
    message: feedback.message,
    pageUrl: feedback.page_url,
    submitterName: submitter?.full_name || null,
    submitterEmail: submitter?.email || null,
    submittedAtIso: feedback.created_at,
    adminUrl: `${SITE_URL}/admin/feedback`,
  })

  const results = await Promise.all(
    recipients.map((admin) =>
      sendEmail({
        to: admin.email,
        subject: template.subject,
        html: template.html,
        emailType: "admin_feedback_alert",
        relatedContentType: "feedback",
        relatedContentId: feedback.id,
        recipientUserId: admin.id,
        metadata: {
          feedbackType: feedback.type,
          source: "feedback_dialog",
        },
      })
    )
  )

  const sent = results.filter((result) => result.success).length
  return NextResponse.json({ success: true, sent, totalRecipients: recipients.length })
}

async function handleStatusChange(
  supabase: SupabaseClient,
  contentType: "media" | "message" | "comment",
  contentId: string,
  newStatus: "approved" | "rejected" | "pending",
  reason?: string | null
) {
  // Get content details and owner info
  const table = contentType === "media" ? "media" : contentType === "message" ? "messages" : "comments"
  
  let query
  if (contentType === "comment") {
    query = supabase
      .from(table)
      .select("*, profiles(full_name, email, email_notifications)")
      .eq("id", contentId)
      .single()
  } else {
    query = supabase
      .from(table)
      .select("*, profiles(full_name, email, email_notifications)")
      .eq("id", contentId)
      .single()
  }

  const { data: content, error } = await query

  if (error || !content) {
    console.error("[Notifications] Content not found:", error)
    return NextResponse.json({ error: "Content not found" }, { status: 404 })
  }

  const profile = firstRelation(
    content.profiles as RelationValue<{ full_name: string; email: string; email_notifications: boolean }>
  )
  if (!profile?.email) {
    console.log("[Notifications] No email for user")
    return NextResponse.json({ success: true, message: "No email to send to" })
  }

  // Check if user has email notifications enabled
  if (profile.email_notifications === false) {
    console.log("[Notifications] User has disabled email notifications")
    return NextResponse.json({ success: true, message: "User has disabled notifications" })
  }

  // Determine content title
  let contentTitle: string
  if (contentType === "comment") {
    contentTitle = (content.comment_text as string)?.substring(0, 50) + "..."
  } else {
    contentTitle = content.title || "Untitled"
  }

  // Build view URL for approved content
  let viewUrl: string | undefined
  if (newStatus === "approved") {
    if (contentType === "media") {
      viewUrl = `${SITE_URL}/gallery`
    } else if (contentType === "message") {
      viewUrl = `${SITE_URL}/messages#${contentId}`
    }
  }

  // Determine display content type
  let displayType: "photo" | "video" | "message" | "comment"
  if (contentType === "media") {
    displayType = content.media_type === "video" ? "video" : "photo"
  } else {
    displayType = contentType
  }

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
  })

  return NextResponse.json({ success: result.success })
}

async function handleNewComment(
  supabase: SupabaseClient,
  contentType: "media" | "message",
  contentId: string,
  commenterId: string,
  commentText: string
) {
  // Get content owner
  const table = contentType === "media" ? "media" : "messages"
  
  const { data: content, error } = await supabase
    .from(table)
    .select("*, profiles(full_name, email, email_notifications)")
    .eq("id", contentId)
    .single()

  if (error || !content) {
    console.error("[Notifications] Content not found:", error)
    return NextResponse.json({ error: "Content not found" }, { status: 404 })
  }

  const contentOwner = firstRelation(
    content.profiles as RelationValue<{ full_name: string; email: string; email_notifications: boolean }>
  )
  if (!contentOwner?.email) {
    return NextResponse.json({ success: true, message: "No email to send to" })
  }

  // Check if user has email notifications enabled
  if (contentOwner.email_notifications === false) {
    console.log("[Notifications] User has disabled email notifications")
    return NextResponse.json({ success: true, message: "User has disabled notifications" })
  }

  // Get commenter info
  const { data: commenter } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", commenterId)
    .single()

  // Determine view URL
  const viewUrl = contentType === "media" 
    ? `${SITE_URL}/gallery`
    : `${SITE_URL}/messages#${contentId}`

  // Determine display type
  let displayType: "photo" | "video" | "message"
  if (contentType === "media") {
    displayType = content.media_type === "video" ? "video" : "photo"
  } else {
    displayType = "message"
  }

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
  })

  return NextResponse.json({ success: result.success })
}

async function handleNewHeart(
  supabase: SupabaseClient,
  contentType: "media" | "message" | "comment",
  contentId: string,
  hearterId: string
) {
  // Get content owner
  const table = contentType === "media" ? "media" : contentType === "message" ? "messages" : "comments"
  
  const { data: content, error } = await supabase
    .from(table)
    .select("*, profiles(id, full_name, email, email_notifications)")
    .eq("id", contentId)
    .single()

  if (error || !content) {
    console.error("[Notifications] Content not found:", error)
    return NextResponse.json({ error: "Content not found" }, { status: 404 })
  }

  const contentOwner = firstRelation(
    content.profiles as RelationValue<{
      id: string
      full_name: string
      email: string
      email_notifications: boolean
    }>
  )
  if (!contentOwner?.email) {
    return NextResponse.json({ success: true, message: "No email to send to" })
  }

  // Don't notify if user hearts their own content
  if (contentOwner.id === hearterId) {
    return NextResponse.json({ success: true, message: "User hearted their own content" })
  }

  // Check if user has email notifications enabled
  if (contentOwner.email_notifications === false) {
    console.log("[Notifications] User has disabled email notifications")
    return NextResponse.json({ success: true, message: "User has disabled notifications" })
  }

  // Get hearter info
  const { data: hearter } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", hearterId)
    .single()

  // Determine view URL
  let viewUrl: string
  if (contentType === "media") {
    viewUrl = `${SITE_URL}/gallery?item=${contentId}`
  } else if (contentType === "message") {
    viewUrl = `${SITE_URL}/messages#${contentId}`
  } else {
    viewUrl = `${SITE_URL}/messages` // For comments, link to messages
  }

  // Determine display type
  let displayType: "photo" | "video" | "message" | "comment"
  if (contentType === "media") {
    displayType = content.media_type === "video" ? "video" : "photo"
  } else {
    displayType = contentType
  }

  // Get content title
  let contentTitle: string
  if (contentType === "comment") {
    contentTitle = (content.comment_text as string)?.substring(0, 50) + "..."
  } else {
    contentTitle = content.title || content.description?.substring(0, 50) || "Untitled"
  }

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
  })

  return NextResponse.json({ success: result.success })
}
