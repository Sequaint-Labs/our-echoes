import { NextResponse } from "next/server"
import { logActivity } from "@/lib/activity-log"
import { createClient } from "@/lib/supabase/server"

// Server-side instrumentation for the donations funnel stage 1 (page views).
// Driven by a small client tracker on /support so we don't accidentally log
// internal RSC re-renders or Next prefetches; we trust the path the client
// reports but only accept the donation surfaces.
const ALLOWED_PATHS = new Set(["/support", "/support/donate"])

interface Body {
  path?: string
  referrer?: string | null
}

export const runtime = "nodejs"

export async function POST(request: Request) {
  let body: Body
  try {
    body = (await request.json()) as Body
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 })
  }

  const path = typeof body.path === "string" ? body.path : null
  if (!path || !ALLOWED_PATHS.has(path)) {
    return NextResponse.json({ ok: false, error: "invalid_path" }, { status: 400 })
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const ipAddress =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    ?? request.headers.get("x-real-ip")
    ?? null
  const userAgent = request.headers.get("user-agent")

  await logActivity({
    userId: user?.id ?? null,
    action: "donation_page_viewed",
    targetType: "system",
    details: {
      path,
      ...(typeof body.referrer === "string" && body.referrer ? { referrer: body.referrer } : {}),
    },
    ipAddress,
    userAgent,
  })

  return NextResponse.json({ ok: true })
}
