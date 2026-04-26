import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { hasPlatformManagementRole } from "@/lib/authz/memberships"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { memorialDisplayName } from "@/lib/site-display/memorial-display-name"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { SiteMembersClient, type SiteMemberRow, type SiteSummary } from "./site-members-client"

export const dynamic = "force-dynamic"

type Params = { siteId: string }

export default async function PlatformSiteDetailPage({
  params,
}: {
  params: Promise<Params>
}) {
  const { siteId } = await params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect(`/auth/login?redirect=/platform-admin/sites/${siteId}`)
  }
  const isPlatformManager = await hasPlatformManagementRole(supabase, user.id)
  if (!isPlatformManager) redirect("/platform-admin")

  const admin = createAdminClient()
  const { data: site, error: siteErr } = await admin
    .from("sites")
    .select(
      "id, slug, name, created_at, is_active, suspended_at, suspension_reason, deleted_at, scheduled_purge_at",
    )
    .eq("id", siteId)
    .maybeSingle()
  if (siteErr) throw new Error(`Failed to load site: ${siteErr.message}`)
  if (!site) notFound()

  const basics = await getMemorialBasics(site.id as string)
  const memorialName = memorialDisplayName({
    memorialName: basics.memorialName,
    fallbackSiteName: (site.name as string | null) ?? null,
    slug: site.slug as string,
  })

  const summary: SiteSummary = {
    id: site.id as string,
    slug: site.slug as string,
    name: (site.name as string | null) ?? null,
    createdAt: site.created_at as string,
    isActive: site.is_active !== false,
    suspendedAt: (site.suspended_at as string | null) ?? null,
    suspensionReason: (site.suspension_reason as string | null) ?? null,
    deletedAt: (site.deleted_at as string | null) ?? null,
    scheduledPurgeAt: (site.scheduled_purge_at as string | null) ?? null,
  }

  const { data: rawMembers, error: memErr } = await admin
    .from("site_memberships")
    .select("user_id, role, profiles:profiles!site_memberships_user_id_fkey(full_name, email)")
    .eq("site_id", siteId)
  if (memErr) throw new Error(`Failed to load members: ${memErr.message}`)

  const members: SiteMemberRow[] = (rawMembers ?? []).map((row) => {
    const profileRel = (row as { profiles: unknown }).profiles
    const profile = Array.isArray(profileRel) ? profileRel[0] : profileRel
    const name = profile && typeof profile === "object" && profile && "full_name" in profile
      ? ((profile as { full_name: string | null }).full_name ?? null)
      : null
    const email = profile && typeof profile === "object" && profile && "email" in profile
      ? ((profile as { email: string | null }).email ?? null)
      : null
    return {
      userId: (row as { user_id: string }).user_id,
      role: String((row as { role: string }).role) as SiteMemberRow["role"],
      fullName: name,
      email,
    }
  })

  members.sort((a, b) => {
    const order: Record<string, number> = {
      memorial_owner: 0,
      memorial_admin: 1,
      contributor: 2,
    }
    const ra = order[a.role] ?? 9
    const rb = order[b.role] ?? 9
    if (ra !== rb) return ra - rb
    const an = (a.fullName ?? a.email ?? "").toLowerCase()
    const bn = (b.fullName ?? b.email ?? "").toLowerCase()
    return an.localeCompare(bn)
  })

  return (
    <div className="space-y-6">
      <div className="pl-12 md:pl-0">
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
          <Link href="/platform-admin/sites">
            <ArrowLeft className="mr-1 h-4 w-4" /> All memorials
          </Link>
        </Button>
        <h1 className="text-2xl md:text-3xl font-semibold text-primary">
          {memorialName}
        </h1>
        <p className="text-muted-foreground font-mono text-sm">
          {summary.slug}.ourechoes.org
        </p>
        {summary.name && summary.name !== memorialName ? (
          <p className="text-xs text-muted-foreground">
            Internal label: <span className="font-mono">{summary.name}</span>
          </p>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Site basics</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div>
            <div className="text-xs text-muted-foreground">Status</div>
            <div className="font-medium">
              {summary.deletedAt
                ? "Pending deletion"
                : summary.suspendedAt
                  ? "Suspended"
                  : summary.isActive
                    ? "Active"
                    : "Inactive"}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Created</div>
            <div className="font-medium">
              {new Date(summary.createdAt).toLocaleDateString()}
            </div>
          </div>
          {summary.suspensionReason ? (
            <div className="col-span-2">
              <div className="text-xs text-muted-foreground">Suspension reason</div>
              <div className="font-medium">{summary.suspensionReason}</div>
            </div>
          ) : null}
          {summary.scheduledPurgeAt ? (
            <div className="col-span-2">
              <div className="text-xs text-muted-foreground">Purge scheduled</div>
              <div className="font-medium">
                {new Date(summary.scheduledPurgeAt).toLocaleString()}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <SiteMembersClient site={summary} members={members} currentUserId={user.id} />
    </div>
  )
}
