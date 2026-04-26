import { redirect } from "next/navigation"
import { createAdminClient } from "@/lib/supabase/admin"
import { getPlatformRolesForUser, hasPlatformManagementRole } from "@/lib/authz/memberships"
import { createClient } from "@/lib/supabase/server"
import { toCanonicalRoleLabel, type MemorialRole, type PlatformRole } from "@/lib/authz/roles"
import { UsersAdminClient, type AdminUserRow, type SiteMembership } from "./users-client"

export const dynamic = "force-dynamic"

const PAGE_SIZE = 200

function normalizePlatformRole(value: unknown): PlatformRole | null {
  return value === "platform_owner" || value === "platform_admin" ? value : null
}

function normalizeMemorialRole(value: unknown): MemorialRole | null {
  return value === "memorial_owner" || value === "memorial_admin" || value === "contributor"
    ? value
    : null
}

async function loadUsers(): Promise<AdminUserRow[]> {
  const admin = createAdminClient()

  // Fetch up to PAGE_SIZE auth users (single page; pagination knob is exposed
  // via PAGE_SIZE for future enhancement).
  const { data: authPage, error: authError } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: PAGE_SIZE,
  })
  if (authError) {
    throw new Error(`Failed to list auth users: ${authError.message}`)
  }
  const authUsers = authPage?.users ?? []
  const userIds = authUsers.map((u) => u.id)

  if (userIds.length === 0) return []

  const [profilesRes, platformRes, siteRes] = await Promise.all([
    admin.from("profiles").select("id, full_name, email").in("id", userIds),
    admin
      .from("platform_memberships")
      .select("user_id, role, suspended_at")
      .in("user_id", userIds),
    admin
      .from("site_memberships")
      .select("user_id, role, sites(slug, name)")
      .in("user_id", userIds),
  ])

  const profilesById = new Map<string, { full_name: string | null; email: string | null }>()
  for (const row of profilesRes.data ?? []) {
    profilesById.set(row.id, {
      full_name: (row as { full_name: string | null }).full_name ?? null,
      email: (row as { email: string | null }).email ?? null,
    })
  }

  const platformByUser = new Map<
    string,
    { role: PlatformRole; suspendedAt: string | null }[]
  >()
  for (const row of platformRes.data ?? []) {
    const role = normalizePlatformRole((row as { role: unknown }).role)
    if (!role) continue
    const userId = (row as { user_id: string }).user_id
    const suspendedAt =
      (row as { suspended_at: string | null }).suspended_at ?? null
    const existing = platformByUser.get(userId) ?? []
    existing.push({ role, suspendedAt })
    platformByUser.set(userId, existing)
  }

  const sitesByUser = new Map<string, SiteMembership[]>()
  for (const row of siteRes.data ?? []) {
    const memorialRole = normalizeMemorialRole((row as { role: unknown }).role)
    if (!memorialRole) continue
    const userId = (row as { user_id: string }).user_id
    const sitesRel = (row as { sites: unknown }).sites
    const site = Array.isArray(sitesRel) ? sitesRel[0] : sitesRel
    if (!site || typeof site !== "object") continue
    const slug = (site as { slug?: string }).slug ?? ""
    const name = (site as { name?: string }).name ?? slug
    const list = sitesByUser.get(userId) ?? []
    list.push({
      slug,
      name,
      role: memorialRole,
      roleLabel: toCanonicalRoleLabel(memorialRole),
    })
    sitesByUser.set(userId, list)
  }

  const rows: AdminUserRow[] = authUsers.map((u) => {
    const profile = profilesById.get(u.id)
    const platformEntries = platformByUser.get(u.id) ?? []
    const platformRoles = platformEntries.map((e) => e.role)
    const activePlatformRoles = platformEntries.filter((e) => !e.suspendedAt).map((e) => e.role)
    const platformSuspendedAt = platformEntries.find((e) => e.suspendedAt)?.suspendedAt ?? null
    return {
      id: u.id,
      email: u.email ?? profile?.email ?? "",
      fullName: profile?.full_name ?? null,
      createdAt: u.created_at ?? null,
      platformRoles,
      platformRoleLabels: platformRoles.map(toCanonicalRoleLabel),
      activePlatformRoles,
      platformSuspendedAt,
      siteMemberships: (sitesByUser.get(u.id) ?? []).sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    }
  })

  rows.sort((a, b) => {
    const an = (a.fullName ?? a.email ?? "").toLowerCase()
    const bn = (b.fullName ?? b.email ?? "").toLowerCase()
    return an.localeCompare(bn)
  })

  return rows
}

export default async function PlatformUsersPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/auth/login?redirect=/platform-admin/users")
  }

  const isPlatformManager = await hasPlatformManagementRole(supabase, user.id)
  if (!isPlatformManager) {
    redirect("/admin")
  }

  const viewerRoles = await getPlatformRolesForUser(supabase, user.id)

  let users: AdminUserRow[] = []
  let loadError: string | null = null
  try {
    users = await loadUsers()
  } catch (err) {
    loadError = err instanceof Error ? err.message : "Failed to load users."
  }

  return (
    <div className="space-y-6">
      <div className="pl-12 md:pl-0">
        <h1 className="font-serif text-3xl text-foreground">Memorial Admins</h1>
        <p className="text-muted-foreground mt-1">
          OurEchoes.org platform users, roles, password resets, and platform-admin lifecycle.
        </p>
      </div>

      <UsersAdminClient
        users={users}
        currentUserId={user.id}
        viewerPlatformRoles={viewerRoles}
        loadError={loadError}
      />
    </div>
  )
}
