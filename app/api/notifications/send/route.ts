import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import {
  dispatchNewCommentNotification,
  dispatchNewHeartNotification,
  dispatchStatusChangeNotification,
  getNotificationServiceClient,
} from "@/lib/notifications/dispatch"

interface NotificationRequest {
  type: "status_change" | "new_comment" | "new_heart"
  contentType?: "media" | "message" | "comment"
  contentId?: string
  newStatus?: "approved" | "rejected" | "pending"
  reason?: string | null
  commenterId?: string
  commentText?: string
  hearterId?: string
}

export async function POST(request: Request) {
  try {
    const authSupabase = await createClient()
    const {
      data: { user },
    } = await authSupabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 })
    }

    const serviceClient = getNotificationServiceClient()
    if (!serviceClient) {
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
    } = body

    if (type === "status_change" && newStatus && contentType && contentId) {
      const outcome = await dispatchStatusChangeNotification({
        serviceClient,
        callerUserId: user.id,
        contentType,
        contentId,
        newStatus,
        reason,
      })
      return NextResponse.json(outcome.body, { status: outcome.status })
    }

    if (
      type === "new_comment" &&
      (contentType === "media" || contentType === "message") &&
      contentId &&
      commenterId &&
      commentText
    ) {
      const outcome = await dispatchNewCommentNotification({
        serviceClient,
        callerUserId: user.id,
        contentType,
        contentId,
        commenterId,
        commentText,
      })
      return NextResponse.json(outcome.body, { status: outcome.status })
    }

    if (type === "new_heart" && contentType && contentId && hearterId) {
      const outcome = await dispatchNewHeartNotification({
        serviceClient,
        callerUserId: user.id,
        contentType,
        contentId,
        hearterId,
      })
      return NextResponse.json(outcome.body, { status: outcome.status })
    }

    return NextResponse.json({ error: "Invalid request" }, { status: 400 })
  } catch (error) {
    console.error("[Notifications API] Error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
