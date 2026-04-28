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
import {
  buildSiteMemberRows,
  normalizeMemorialRole,
} from "./site-user-aggregation.mjs"

export const dynamic = "force-dynamic"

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
          <span className="font-mono">name.OurEchoes.org/admin/members</span>) or with{" "}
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
  const callerRole = normalizeMemorialRole(callerMembership.data?.role) as SiteMemberRole | null
  const isAdminOnSite = callerRole === "memorial_admin"
  const isPlatformManager = await hasPlatformManagementRole(supabase, user.id)
  const canManage = isAdminOnSite || isPlatformManager

  // Need at least admin role to view at all.
  if (!isPlatformManager && callerRole !== "memorial_admin") {
    redirect("/admin")
  }

  // One query each per source -- collect distinct user ids, then a single
  // profiles fetch. The admin client is already service-role so RLS doesn't
  // hide rows here.
  const [membershipsRes, mediaRes, messagesRes, commentsRes] = await Promise.all([
    admin
      .from("site_memberships")
      .select("user_id, role, is_family, is_unmoderated, suspended_at")
      .eq("site_id", site.id),
    admin.from("media").select("user_id").eq("site_id", site.id),
    admin.from("messages").select("user_id").eq("site_id", site.id),
    admin.from("comments").select("user_id").eq("site_id", site.id),
  ])

  const memberships = (membershipsRes.data ?? []) as Array<{
    user_id: string
    role: string
    is_family: boolean | null
    is_unmoderated: boolean | null
    suspended_at: string | null
  }>
  type MaybeUserIdRow = { user_id: string | null }
  const media = (mediaRes.data ?? []) as MaybeUserIdRow[]
  const messages = (messagesRes.data ?? []) as MaybeUserIdRow[]
  const comments = (commentsRes.data ?? []) as MaybeUserIdRow[]

  const userIdSet = new Set<string>()
  for (const m of memberships) if (m.user_id) userIdSet.add(m.user_id)
  for (const r of media) if (r.user_id) userIdSet.add(r.user_id)
  for (const r of messages) if (r.user_id) userIdSet.add(r.user_id)
  for (const r of comments) if (r.user_id) userIdSet.add(r.user_id)
  const userIds = Array.from(userIdSet)

  const { data: profiles } = userIds.length
    ? await admin.from("profiles").select("id, full_name, email, created_at").in("id", userIds)
    : { data: [] }

  const rows = buildSiteMemberRows({
    memberships,
    media,
    messages,
    comments,
    profiles: (profiles ?? []) as Array<{ id: string; full_name: string | null; email: string | null; created_at: string | null }>,
    currentUserId: user.id,
  }) as MemberRow[]

  // Filter out platform admins who have no explicit site membership (just "passing through")
  const membershipUserIds = new Set(memberships.map((m) => m.user_id))
  const { data: platformMembers } = await admin
    .from("platform_memberships")
    .select("user_id")
  const platformUserIds = new Set((platformMembers ?? []).map((r: { user_id: string }) => r.user_id))
  const filteredRows = rows.filter(
    (r) => membershipUserIds.has(r.userId) || !platformUserIds.has(r.userId),
  )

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
      members={filteredRows}
      canManage={canManage}
      canDeleteUser={isPlatformManager}
    />
  )
}
