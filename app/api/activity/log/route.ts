import { NextResponse } from "next/server"
import { logActivity } from "@/lib/activity-log"

type PublicLogAction = "user_signup" | "user_signup_failed" | "user_login_failed"

interface PublicLogBody {
  action: PublicLogAction
  email?: string
  reason?: string
  stage?: string
  metadata?: Record<string, unknown>
}

const ALLOWED_ACTIONS: PublicLogAction[] = ["user_signup", "user_signup_failed", "user_login_failed"]

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as PublicLogBody
    if (!body?.action || !ALLOWED_ACTIONS.includes(body.action)) {
      return NextResponse.json({ ok: false, error: "invalid_action" }, { status: 400 })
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
