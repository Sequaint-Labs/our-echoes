import { createClient } from "@supabase/supabase-js"
import type { SupabaseClient } from "@supabase/supabase-js"

const ACTIVITY_LOG_TIMEOUT_MS = 1200

let cachedServiceClient: SupabaseClient | null | undefined

// Use service role for logging (bypasses RLS).
const getServiceClient = () => {
  if (cachedServiceClient !== undefined) return cachedServiceClient

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceRoleKey) {
    cachedServiceClient = null
    return cachedServiceClient
  }

  cachedServiceClient = createClient(supabaseUrl, serviceRoleKey)
  return cachedServiceClient
}

const withTimeout = async <T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> => {
  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs)
  })
  return Promise.race([promise, timeoutPromise])
}

const truncateString = (value: string, max = 500) =>
  value.length > max ? `${value.slice(0, max)}...` : value

const sanitizeDetails = (
  details: Record<string, unknown> | null | undefined
): Record<string, unknown> => {
  if (!details) return {}
  return Object.entries(details).slice(0, 40).reduce<Record<string, unknown>>((acc, [key, value]) => {
    if (typeof value === "string") {
      acc[key] = truncateString(value)
      return acc
    }
    if (value instanceof Error) {
      acc[key] = {
        name: value.name,
        message: truncateString(value.message),
      }
      return acc
    }
    acc[key] = value
    return acc
  }, {})
}

export type ActivityAction =
  | "user_signup"
  | "user_login"
  | "user_logout"
  | "user_signup_failed"
  | "user_login_failed"
  | "media_upload"
  | "media_upload_failed"
  | "media_approved"
  | "media_rejected"
  | "media_deleted"
  | "message_submit"
  | "message_submit_failed"
  | "message_approved"
  | "message_rejected"
  | "message_deleted"
  | "comment_add"
  | "comment_edit"
  | "comment_delete"
  | "comment_approved"
  | "comment_rejected"
  | "heart_add"
  | "heart_remove"
  | "profile_update"
  | "settings_change"
  | "admin_action"
  | "platform_admin_password_set"
  | "platform_admin_added"
  | "platform_admin_suspended"
  | "platform_admin_reinstated"
  | "platform_admin_removed"
  | "platform_user_name_updated"
  | "platform_origin_story_updated"
  | "site_suspended"
  | "site_reinstated"
  | "site_dispute_hold_set"
  | "site_dispute_hold_cleared"
  | "site_soft_deleted"
  | "site_reinstated_from_delete"
  | "site_hard_purged"
  | "site_data_exported"
  | "site_deletion_requested"
  | "site_deletion_canceled"
  | "user_deleted"
  | "memorial_member_added"
  | "memorial_member_role_changed"
  | "memorial_member_removed"
  | "memorial_member_name_updated"
  | "memorial_member_password_reset"
  | "memorial_member_magic_link_sent"
  | "memorial_member_family_set"
  | "memorial_member_unmoderated_set"
  | "memorial_member_suspended"
  | "memorial_member_reinstated"
  | "memorial_owner_transferred"
  | "memorial_basics_updated"
  | "memorial_slug_changed"
  | "memorial_published"
  | "memorial_unpublished"
  | "site_theme_updated"
  | "site_theme_reset"
  | "site_domain_added"
  | "site_domain_verified"
  | "site_domain_primary_set"
  | "site_domain_removed"
  | "donation_succeeded"
  | "donation_refunded"
  | "donation_page_viewed"

export interface ActivityLogParams {
  userId?: string | null
  userName?: string | null
  action: ActivityAction
  targetType?: "media" | "message" | "comment" | "profile" | "heart" | "auth" | "system" | "site" | null
  targetId?: string | null
  // Optional site scope. When omitted (e.g. for platform-level events such as
  // site_hard_purged), the row is inserted with site_id = NULL so it survives
  // ON DELETE CASCADE on public.sites.
  siteId?: string | null
  details?: Record<string, unknown> | null
  ipAddress?: string | null
  userAgent?: string | null
}

export async function logActivity(params: ActivityLogParams) {
  const supabase = getServiceClient()
  if (!supabase) {
    console.warn("[Activity] No service client, skipping log:", params.action)
    return
  }

  try {
    const { error } = await withTimeout(
      Promise.resolve(
        supabase.from("activity_logs").insert({
          user_id: params.userId || null,
          user_name: params.userName || null,
          action: params.action,
          target_type: params.targetType || null,
          target_id: params.targetId || null,
          site_id: params.siteId ?? null,
          details: sanitizeDetails(params.details),
          ip_address: params.ipAddress || null,
          user_agent: params.userAgent || null,
        })
      ),
      ACTIVITY_LOG_TIMEOUT_MS,
      "activity log insert"
    )

    if (error) {
      console.error("[Activity] Failed to log:", error)
    }
  } catch (err) {
    console.error("[Activity] Error logging activity:", err)
  }
}

// Convenience functions for common actions
export async function logMediaUpload(userId: string, mediaId: string, mediaType: "photo" | "video", title: string) {
  await logActivity({
    userId,
    action: "media_upload",
    targetType: "media",
    targetId: mediaId,
    details: { mediaType, title },
  })
}

export async function logModeration(
  adminId: string,
  action: "media_approved" | "media_rejected" | "message_approved" | "message_rejected" | "comment_approved" | "comment_rejected",
  targetType: "media" | "message" | "comment",
  targetId: string,
  reason?: string
) {
  await logActivity({
    userId: adminId,
    action,
    targetType,
    targetId,
    details: reason ? { reason } : undefined,
  })
}

export async function logComment(userId: string, action: "comment_add" | "comment_edit" | "comment_delete", commentId: string, contentType?: string, contentId?: string) {
  await logActivity({
    userId,
    action,
    targetType: "comment",
    targetId: commentId,
    details: contentType && contentId ? { contentType, contentId } : undefined,
  })
}

export async function logHeart(userId: string, action: "heart_add" | "heart_remove", contentType: string, contentId: string) {
  await logActivity({
    userId,
    action,
    targetType: "heart",
    targetId: contentId,
    details: { contentType },
  })
}

export async function logAuth(
  userId: string | null,
  action: "user_signup" | "user_login" | "user_logout" | "user_signup_failed" | "user_login_failed",
  email?: string,
  details?: Record<string, unknown>
) {
  await logActivity({
    userId,
    action,
    targetType: action.endsWith("_failed") ? "auth" : "profile",
    targetId: userId,
    details: {
      ...(email ? { email } : {}),
      ...(details || {}),
    },
  })
}

export async function logSettingsChange(userId: string, setting: string, newValue: unknown) {
  await logActivity({
    userId,
    action: "settings_change",
    targetType: "profile",
    targetId: userId,
    details: { setting, newValue },
  })
}
