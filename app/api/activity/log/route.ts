import { NextResponse } from "next/server"
import { logActivity, logAuth } from "@/lib/activity-log"
import { createClient } from "@/lib/supabase/server"

type PublicLogAction =
  | "user_signup"
  | "user_signup_failed"
  | "user_login_failed"
  | "user_login"
  | "user_logout"

interface PublicLogBody {
  action: PublicLogAction
  email?: string
  reason?: string
  stage?: string
  metadata?: Record<string, unknown>
}

const ALLOWED_ACTIONS: PublicLogAction[] = [
  "user_signup",
  "user_signup_failed",
  "user_login_failed",
  "user_login",
  "user_logout",
]

const IDENTIFIED_ACTIONS: PublicLogAction[] = ["user_login", "user_logout"]

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as PublicLogBody
    if (!body?.action || !ALLOWED_ACTIONS.includes(body.action)) {
      return NextResponse.json({ ok: false, error: "invalid_action" }, { status: 400 })
    }

    if (IDENTIFIED_ACTIONS.includes(body.action)) {
      // For success-side login / logout we ignore any client-supplied
      // identity and read it from the authenticated cookie session, so
      // a malicious caller can't write activity rows under another
      // user's id.
      const supabase = await createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        return NextResponse.json({ ok: false, error: "no_session" }, { status: 401 })
      }
      await logAuth(
        user.id,
        body.action,
        user.email ?? undefined,
        {
          ...(typeof body.stage === "string" ? { stage: body.stage } : {}),
          ...(body.metadata || {}),
        },
      )
      return NextResponse.json({ ok: true })
    }

    await logActivity({
      action: body.action,
      targetType: "auth",
      details: {
        ...(typeof body.email === "string" ? { email: body.email.trim().toLowerCase() } : {}),
        ...(typeof body.reason === "string" ? { reason: body.reason } : {}),
        ...(typeof body.stage === "string" ? { stage: body.stage } : {}),
        ...(body.metadata || {}),
      },
    })

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("[Activity Log API] Failed to log event:", error)
    return NextResponse.json({ ok: false, error: "internal_error" }, { status: 500 })
  }
}
