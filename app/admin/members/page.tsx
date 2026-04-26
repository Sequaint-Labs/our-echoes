import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { hasPlatformManagementRole } from "@/lib/authz/memberships"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { memorialDisplayName } from "@/lib/site-display/memorial-display-name"
import { Card, CardContent } from "@/components/ui/card"
import { MembersClient, type MemberRow } from "./members-client"
import type { SiteMemberRole } from "./actions"

export const dynamic = "force-dynamic"

function normalizeRole(value: unknown): SiteMemberRole | null {
  return value === "memorial_owner" || value === "memorial_admin" || value === "contributor"
    ? value
    : null
}

export default async function MembersPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect("/auth/login?redirect=/admin/members")
  }

  const siteContext = await resolveCurrentSite()
  const site = siteContext.site
  if (!site) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">
          No active site. Open this page from a memorial subdomain (e.g.{" "}
          <span className="font-mono">name.ourechoes.org/admin/members</span>) or with{" "}
          <span className="font-mono">?site=&lt;slug&gt;</span> in local dev.
        </CardContent>
      </Card>
    )
  }

  const admin = createAdminClient()

  // Caller's role on this site. Owners can manage; platform managers can also manage.
  const callerMembership = await admin
    .from("site_memberships")
    .select("role")
    .eq("site_id", site.id)
    .eq("user_id", user.id)
    .maybeSingle()
  const isOwnerOnSite = normalizeRole(callerMembership.data?.role) === "memorial_owner"
  const isPlatformManager = await hasPlatformManagementRole(supabase, user.id)
  const canManage = isOwnerOnSite || isPlatformManager

  // Need at least admin role to view at all (memorial admins see, owners manage).
  const callerRole = normalizeRole(callerMembership.data?.role)
  if (!isPlatformManager && callerRole !== "memorial_owner" && callerRole !== "memorial_admin") {
    redirect("/admin")
  }

  // Load members with profile info via two queries (no RLS-bypassing joins
  // across schemas; admin client is already service-role).
  const { data: memberships } = await admin
    .from("site_memberships")
    .select("user_id, role")
    .eq("site_id", site.id)
  const userIds = (memberships ?? []).map((m) => m.user_id)
  const { data: profiles } = userIds.length
    ? await admin.from("profiles").select("id, full_name, email").in("id", userIds)
    : { data: [] }

  const profileById = new Map(
    (profiles ?? []).map((p) => [p.id as string, p as { id: string; full_name: string | null; email: string | null }]),
  )

  const members: MemberRow[] = (memberships ?? [])
    .map((m) => {
      const role = normalizeRole(m.role)
      if (!role) return null
      const profile = profileById.get(m.user_id as string)
      return {
        userId: m.user_id as string,
        fullName: profile?.full_name ?? null,
        email: profile?.email ?? null,
        role,
        isCurrentUser: m.user_id === user.id,
      } satisfies MemberRow
    })
    .filter((m): m is MemberRow => m !== null)
    .sort((a, b) => {
      const rank: Record<SiteMemberRole, number> = {
        memorial_owner: 0,
        memorial_admin: 1,
        contributor: 2,
      }
      const r = rank[a.role] - rank[b.role]
      if (r !== 0) return r
      return (a.fullName ?? a.email ?? "").localeCompare(b.fullName ?? b.email ?? "")
    })

  const basics = await getMemorialBasics(site.id)
  const memorialName = memorialDisplayName({
    memorialName: basics.memorialName,
    fallbackSiteName: site.name,
    slug: site.slug,
  })

  return (
    <MembersClient
      siteId={site.id}
      siteName={memorialName}
      members={members}
      canManage={canManage}
    />
  )
}
