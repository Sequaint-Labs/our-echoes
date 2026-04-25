import { NextResponse } from "next/server"
import { hasPlatformManagementRole } from "@/lib/authz/memberships"
import { getMediaReportingSnapshot } from "@/lib/reporting/media-reporting"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"

export async function GET(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 })
  }

  const canManagePlatform = await hasPlatformManagementRole(supabase, user.id)
  if (!canManagePlatform) {
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 })
  }

  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
  } catch {
    return NextResponse.json(
      { ok: false, error: "service_role_not_configured" },
      { status: 503 },
    )
  }

  const { searchParams } = new URL(request.url)
  const days = searchParams.get("days")

  try {
    const reporting = await getMediaReportingSnapshot(admin, days)
    return NextResponse.json({ ok: true, ...reporting })
  } catch (error) {
    console.error("[Media Reporting API] Failed to build reporting snapshot:", error)
    return NextResponse.json({ ok: false, error: "internal_error" }, { status: 500 })
  }
}
