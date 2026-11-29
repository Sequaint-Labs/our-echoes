import { redirect } from "next/navigation"
import { Flag } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { hasPlatformManagementRole } from "@/lib/authz/memberships"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { PlatformReportsClient, type PlatformReportQueueRow } from "./reports-client"

export const dynamic = "force-dynamic"

type RawReportRow = {
  id: string
  kind: "abuse_report" | "feedback"
  category: string
  site_id: string | null
  content_type: string | null
  content_id: string | null
  reporter_user_id: string | null
  reporter_email: string | null
  message: string
  page_url: string | null
  is_urgent: boolean
  metadata: Record<string, unknown> | null
  status: "open" | "investigating" | "resolved" | "dismissed"
  resolution_note: string | null
  resolved_by: string | null
  resolved_at: string | null
  created_at: string
  updated_at: string
}

type SiteSummary = {
  id: string
  slug: string
  name: string | null
  dispute_hold_at: string | null
  dispute_hold_reason: string | null
  published_at: string | null
}

export default async function PlatformReportsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/auth/login?redirect=/platform-admin/reports")
  }

  const isPlatformManager = await hasPlatformManagementRole(supabase, user.id)
  if (!isPlatformManager) {
    redirect("/platform-admin")
  }

  const admin = createAdminClient()
  const { data: rawReports, error: reportsErr } = await admin
    .from("platform_reports")
    .select(
      "id, kind, category, site_id, content_type, content_id, reporter_user_id, reporter_email, message, page_url, is_urgent, metadata, status, resolution_note, resolved_by, resolved_at, created_at, updated_at",
    )
    .order("is_urgent", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(200)

  const reportRows: RawReportRow[] = !reportsErr && rawReports ? (rawReports as RawReportRow[]) : []

  const siteIds = Array.from(
    new Set(
      reportRows
        .map((r) => r.site_id)
        .filter((id): id is string => typeof id === "string" && id.length > 0),
    ),
  )

  const sitesById = new Map<string, SiteSummary>()
  if (siteIds.length > 0) {
    const { data: sitesData } = await admin
      .from("sites")
      .select("id, slug, name, dispute_hold_at, dispute_hold_reason, published_at")
      .in("id", siteIds)

    for (const site of (sitesData ?? []) as SiteSummary[]) {
      sitesById.set(site.id, site)
    }
  }

  const enriched: PlatformReportQueueRow[] = reportRows.map((row) => {
    const site = row.site_id ? sitesById.get(row.site_id) ?? null : null
    return {
      id: row.id,
      kind: row.kind,
      category: row.category,
      siteId: row.site_id,
      siteSlug: site?.slug ?? null,
      siteName: site?.name ?? null,
      siteDisputeHoldAt: site?.dispute_hold_at ?? null,
      siteDisputeHoldReason: site?.dispute_hold_reason ?? null,
      sitePublishedAt: site?.published_at ?? null,
      contentType: row.content_type,
      contentId: row.content_id,
      reporterEmail: row.reporter_email,
      message: row.message,
      pageUrl: row.page_url,
      isUrgent: row.is_urgent,
      metadata: row.metadata ?? {},
      status: row.status,
      resolutionNote: row.resolution_note,
      resolvedAt: row.resolved_at,
      createdAt: row.created_at,
    }
  })

  return (
    <div className="space-y-6">
      <div className="pl-12 md:pl-0">
        <h1 className="text-2xl md:text-3xl font-semibold text-primary">Reports &amp; safety</h1>
        <p className="text-muted-foreground">
          Review visitor concern reports, Moderation Shield quarantined items, and first-party feedback.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Flag className="h-5 w-5 text-primary" />
            Trust &amp; Safety Intake Queue
          </CardTitle>
          <CardDescription>
            Urgent reports (living-person/fake memorials, shield quarantines, or &ge;3 reports within 7 days of
            publish) surface at the top. Placing a Dispute Hold keeps approved memories online while freezing edits.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground">
          Reports persist in Supabase regardless of visitor cookie consent. Shielded submissions remain hidden from
          grieving families in memorial moderation queues.
        </CardContent>
      </Card>

      <PlatformReportsClient initialReports={enriched} loadError={reportsErr?.message ?? null} />
    </div>
  )
}
