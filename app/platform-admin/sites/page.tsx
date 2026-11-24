import { redirect } from "next/navigation"
import { headers } from "next/headers"
import { Building2 } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { hasPlatformManagementRole } from "@/lib/authz/memberships"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { memorialDisplayName } from "@/lib/site-display/memorial-display-name"
import { computeSiteCompleteness } from "@/lib/site-health/completeness"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { PlatformSitesClient, type PlatformSiteRow } from "./sites-client"
import {
  SITES_PAGE_SIZE,
  parseSitesPageState,
  resolveSitesSearchParams,
} from "./query-params.mjs"

export const dynamic = "force-dynamic"

type SiteRow = {
  id: string
  slug: string
  name: string | null
  created_at: string
  updated_at: string | null
  is_active: boolean | null
  suspended_at: string | null
  suspension_reason: string | null
  deleted_at: string | null
  scheduled_purge_at: string | null
  published_at: string | null
  dispute_hold_at?: string | null
  dispute_hold_reason?: string | null
  last_admin_activity_at: string | null
  reminder_sent_at: string | null
}

type SitesPageState = {
  query: string
  status: "all" | "active" | "suspended" | "deleted" | "unpublished"
  health: "all" | "low" | "medium" | "high"
  sort: "created" | "activity_asc" | "activity_desc"
  page: number
}

type SitesResult = {
  rows: PlatformSiteRow[]
  totalCount: number
  hasMore: boolean
}

function memorialAdminUrlForSlug(slug: string, host: string | null): string {
  const cleanHost = (host ?? "ourechoes.org").replace(/^https?:\/\//, "")
  const parts = cleanHost.split(".")
  const isLocalhost = cleanHost.startsWith("localhost") || cleanHost.endsWith(".localhost")
  let baseHost = cleanHost
  if (isLocalhost) {
    const [hostnamePart, portPart] = cleanHost.split(":")
    const hostnameParts = hostnamePart.split(".")
    const port = portPart ? `:${portPart}` : ""
    baseHost = hostnameParts.length > 1 ? `localhost${port}` : `${hostnamePart}${port}`
    return `http://${slug}.${baseHost}/admin`
  }
  if (parts.length > 2) {
    baseHost = parts.slice(-2).join(".")
  }
  return `https://${slug}.${baseHost}/admin`
}

function sanitizeLikeValue(value: string): string {
  return value.replaceAll(",", " ").replaceAll("%", "").trim()
}

async function loadSitesWithCounts(state: SitesPageState, currentHost: string | null): Promise<SitesResult> {
  const admin = createAdminClient()
  const from = (state.page - 1) * SITES_PAGE_SIZE
  const to = from + SITES_PAGE_SIZE - 1

  let query = admin
    .from("sites")
    .select(
      "id, slug, name, created_at, updated_at, is_active, suspended_at, suspension_reason, deleted_at, scheduled_purge_at, published_at, dispute_hold_at, dispute_hold_reason, last_admin_activity_at, reminder_sent_at",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .range(from, to)

  if (state.query) {
    const likeValue = sanitizeLikeValue(state.query)
    if (likeValue) {
      query = query.or(`slug.ilike.%${likeValue}%,name.ilike.%${likeValue}%`)
    }
  }

  if (state.status === "active") {
    query = query
      .is("deleted_at", null)
      .is("suspended_at", null)
      .neq("is_active", false)
      .not("published_at", "is", null)
  } else if (state.status === "suspended") {
    query = query.is("deleted_at", null).not("suspended_at", "is", null)
  } else if (state.status === "deleted") {
    query = query.not("deleted_at", "is", null)
  } else if (state.status === "unpublished") {
    query = query.is("deleted_at", null).is("suspended_at", null).is("published_at", null)
  }

  let { data, error, count } = await query

  if (error && /dispute_hold/.test(String(error.message ?? ""))) {
    let fallbackQuery = admin
      .from("sites")
      .select(
        "id, slug, name, created_at, updated_at, is_active, suspended_at, suspension_reason, deleted_at, scheduled_purge_at, published_at, last_admin_activity_at, reminder_sent_at",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(from, to)
    if (state.query) {
      const likeValue = sanitizeLikeValue(state.query)
      if (likeValue) {
        fallbackQuery = fallbackQuery.or(`slug.ilike.%${likeValue}%,name.ilike.%${likeValue}%`)
      }
    }
    if (state.status === "active") {
      fallbackQuery = fallbackQuery
        .is("deleted_at", null)
        .is("suspended_at", null)
        .neq("is_active", false)
        .not("published_at", "is", null)
    } else if (state.status === "suspended") {
      fallbackQuery = fallbackQuery.is("deleted_at", null).not("suspended_at", "is", null)
    } else if (state.status === "deleted") {
      fallbackQuery = fallbackQuery.not("deleted_at", "is", null)
    } else if (state.status === "unpublished") {
      fallbackQuery = fallbackQuery.is("deleted_at", null).is("suspended_at", null).is("published_at", null)
    }
    const fallbackRes = await fallbackQuery
    data = fallbackRes.data as typeof data
    error = fallbackRes.error
    count = fallbackRes.count
  }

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

  const completenessScores = await Promise.all(
    rows.map((row) => computeSiteCompleteness(row.id, admin)),
  )

  const mappedRows = rows.map((row, i) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    memorialName: memorialNames[i],
    createdAt: row.created_at,
    lastModifiedAt: row.updated_at ?? row.created_at,
    isActive: row.is_active !== false,
    suspendedAt: row.suspended_at,
    suspensionReason: row.suspension_reason,
    deletedAt: row.deleted_at,
    scheduledPurgeAt: row.scheduled_purge_at,
    publishedAt: row.published_at,
    disputeHoldAt: row.dispute_hold_at ?? null,
    disputeHoldReason: row.dispute_hold_reason ?? null,
    adminUrl: memorialAdminUrlForSlug(row.slug, currentHost),
    counts: counts[i],
    completeness: completenessScores[i].score,
    completenessSteps: completenessScores[i].steps,
    lastAdminActivityAt: row.last_admin_activity_at,
    reminderSentAt: row.reminder_sent_at,
  }))

  const totalCount = count ?? 0
  const hasMore = from + mappedRows.length < totalCount
  return { rows: mappedRows, totalCount, hasMore }
}

type SitesPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}

export default async function PlatformSitesPage({ searchParams }: SitesPageProps) {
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

  const params = await resolveSitesSearchParams(searchParams)
  const pageState = parseSitesPageState(params) as SitesPageState
  const headerStore = await headers()
  const currentHost = headerStore.get("x-forwarded-host") ?? headerStore.get("host")
  const { rows: allRows, totalCount, hasMore } = await loadSitesWithCounts(pageState, currentHost)

  // Server-side health filtering
  let rows = allRows
  if (pageState.health !== "all") {
    rows = allRows.filter((r) => {
      if (pageState.health === "low") return r.completeness < 30
      if (pageState.health === "medium") return r.completeness >= 30 && r.completeness <= 70
      return r.completeness > 70
    })
  }

  // Server-side sort
  if (pageState.sort === "activity_desc") {
    rows = [...rows].sort((a, b) => {
      if (!a.lastAdminActivityAt && !b.lastAdminActivityAt) return 0
      if (!a.lastAdminActivityAt) return 1
      if (!b.lastAdminActivityAt) return -1
      return new Date(b.lastAdminActivityAt).getTime() - new Date(a.lastAdminActivityAt).getTime()
    })
  } else if (pageState.sort === "activity_asc") {
    rows = [...rows].sort((a, b) => {
      if (!a.lastAdminActivityAt && !b.lastAdminActivityAt) return 0
      if (!a.lastAdminActivityAt) return 1
      if (!b.lastAdminActivityAt) return -1
      return new Date(a.lastAdminActivityAt).getTime() - new Date(b.lastAdminActivityAt).getTime()
    })
  }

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

      <PlatformSitesClient
        rows={rows}
        totalCount={totalCount}
        hasMore={hasMore}
        page={pageState.page}
        query={pageState.query}
        status={pageState.status}
        health={pageState.health}
        sort={pageState.sort}
      />
    </div>
  )
}
