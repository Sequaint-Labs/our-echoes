import { redirect } from "next/navigation"
import { Building2 } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { hasPlatformManagementRole } from "@/lib/authz/memberships"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { memorialDisplayName } from "@/lib/site-display/memorial-display-name"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { PlatformSitesClient, type PlatformSiteRow } from "./sites-client"

export const dynamic = "force-dynamic"

type SiteRow = {
  id: string
  slug: string
  name: string | null
  created_at: string
  is_active: boolean | null
  suspended_at: string | null
  suspension_reason: string | null
  deleted_at: string | null
  scheduled_purge_at: string | null
}

async function loadSitesWithCounts(): Promise<PlatformSiteRow[]> {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from("sites")
    .select(
      "id, slug, name, created_at, is_active, suspended_at, suspension_reason, deleted_at, scheduled_purge_at",
    )
    .order("created_at", { ascending: false })
  if (error) {
    throw new Error(`Failed to list sites: ${error.message}`)
  }
  const rows = (data ?? []) as SiteRow[]

  // Best-effort counts. Use head: true count queries; failures degrade to 0.
  const counts = await Promise.all(
    rows.map(async (row) => {
      const safeCount = async (table: string) => {
        try {
          const { count } = await admin
            .from(table)
            .select("id", { count: "exact", head: true })
            .eq("site_id", row.id)
          return count ?? 0
        } catch {
          return 0
        }
      }
      const [media, messages, members] = await Promise.all([
        safeCount("media"),
        safeCount("messages"),
        safeCount("site_memberships"),
      ])
      return { media, messages, contributors: members }
    }),
  )

  const memorialNames = await Promise.all(
    rows.map(async (row) => {
      const basics = await getMemorialBasics(row.id)
      return memorialDisplayName({
        memorialName: basics.memorialName,
        fallbackSiteName: row.name,
        slug: row.slug,
      })
    }),
  )

  return rows.map((row, i) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    memorialName: memorialNames[i],
    createdAt: row.created_at,
    isActive: row.is_active !== false,
    suspendedAt: row.suspended_at,
    suspensionReason: row.suspension_reason,
    deletedAt: row.deleted_at,
    scheduledPurgeAt: row.scheduled_purge_at,
    counts: counts[i],
  }))
}

export default async function PlatformSitesPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect("/auth/login?redirect=/platform-admin/sites")
  }
  const isPlatformManager = await hasPlatformManagementRole(supabase, user.id)
  if (!isPlatformManager) {
    redirect("/platform-admin")
  }

  const rows = await loadSitesWithCounts()

  return (
    <div className="space-y-6">
      <div className="pl-12 md:pl-0">
        <h1 className="text-2xl md:text-3xl font-semibold text-primary">All memorials</h1>
        <p className="text-muted-foreground">
          Every memorial site on OurEchoes.org. Suspend, reinstate, soft-delete, or purge from the row menu.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Building2 className="h-5 w-5 text-primary" />
            Lifecycle controls
          </CardTitle>
          <CardDescription>
            Suspend hides a site from visitors but preserves data. Soft delete starts a grace period. Purge
            permanently removes the site and every dependent row + media file.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground">
          All actions are recorded in the platform activity log with actor, target site, and reason.
        </CardContent>
      </Card>

      <PlatformSitesClient rows={rows} />
    </div>
  )
}
