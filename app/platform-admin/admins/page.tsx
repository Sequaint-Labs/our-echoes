import { redirect } from "next/navigation"
import { createAdminClient } from "@/lib/supabase/admin"
import { getPlatformRolesForUser, hasPlatformManagementRole } from "@/lib/authz/memberships"
import { createClient } from "@/lib/supabase/server"
import { toCanonicalRoleLabel, type MemorialRole, type PlatformRole } from "@/lib/authz/roles"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { memorialDisplayName } from "@/lib/site-display/memorial-display-name"
import { listAllAuthUsers } from "@/lib/users/find-user-by-email.mjs"
import {
  AdminsManagementClient,
  type AdminUserRow,
  type SiteMembership,
  type SitePickerOption,
} from "./admins-client"

export const dynamic = "force-dynamic"

const PAGE_SIZE = 200

function normalizePlatformRole(value: unknown): PlatformRole | null {
  return value === "platform_owner" || value === "platform_admin" ? value : null
}

function normalizeMemorialRole(value: unknown): MemorialRole | null {
  if (value === "memorial_owner") return "memorial_admin"
  return value === "memorial_admin" || value === "contributor" ? value : null
}

type SiteRow = {
  id: string
  slug: string
  name: string | null
  suspended_at: string | null
  deleted_at: string | null
}

async function loadSites(): Promise<{
  sitesById: Map<string, { id: string; slug: string; displayName: string }>
  pickerOptions: SitePickerOption[]
}> {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from("sites")
    .select("id, slug, name, suspended_at, deleted_at")
    .order("created_at", { ascending: false })
  if (error) throw new Error(`Failed to list sites: ${error.message}`)
  const rows = (data ?? []) as SiteRow[]

  // Resolve display names from site_settings (best-effort; falls back to slug).
  const displayNames = await Promise.all(
    rows.map(async (row) => {
      try {
        const basics = await getMemorialBasics(row.id)
        return memorialDisplayName({
          memorialName: basics.memorialName,
          fallbackSiteName: row.name,
          slug: row.slug,
        })
      } catch {
        return memorialDisplayName({ fallbackSiteName: row.name, slug: row.slug })
      }
    }),
  )

  const sitesById = new Map<string, { id: string; slug: string; displayName: string }>()
  rows.forEach((row, i) => {
    sitesById.set(row.id, { id: row.id, slug: row.slug, displayName: displayNames[i] })
  })

  // Picker excludes deleted; suspended sites still appear (Platform Admin
  // may need to manage them) but flagged so the UI can hint.
  const pickerOptions: SitePickerOption[] = rows
    .filter((row) => !row.deleted_at)
    .map((row, i) => ({
      id: row.id,
      slug: row.slug,
      displayName: displayNames[i],
      suspended: Boolean(row.suspended_at),
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName))

  return { sitesById, pickerOptions }
}

async function loadUsers(
  sitesById: Map<string, { id: string; slug: string; displayName: string }>,
): Promise<AdminUserRow[]> {
  const admin = createAdminClient()

  const authListResult = await listAllAuthUsers(admin, { perPage: PAGE_SIZE })
  if (!authListResult.ok) {
    throw new Error(`Failed to list auth users: ${authListResult.error}`)
  }
  const authUsers = authListResult.users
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
      .select("user_id, role, site_id")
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
    const siteId = (row as { site_id: string }).site_id
    const site = sitesById.get(siteId)
    if (!site) continue
    const list = sitesByUser.get(userId) ?? []
    list.push({
      siteId,
      slug: site.slug,
      name: site.displayName,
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

export default async function PlatformAdminsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/auth/login?redirect=/platform-admin/admins")
  }

  const isPlatformManager = await hasPlatformManagementRole(supabase, user.id)
  if (!isPlatformManager) {
    redirect("/admin")
  }

  const viewerRoles = await getPlatformRolesForUser(supabase, user.id)

  let users: AdminUserRow[] = []
  let sitePickerOptions: SitePickerOption[] = []
  let loadError: string | null = null
  try {
    const { sitesById, pickerOptions } = await loadSites()
    sitePickerOptions = pickerOptions
    users = await loadUsers(sitesById)
  } catch (err) {
    loadError = err instanceof Error ? err.message : "Failed to load admins."
  }

  return (
    <div className="space-y-6">
      <div className="pl-12 md:pl-0">
        <h1 className="font-serif text-3xl text-foreground">Manage Admins</h1>
        <p className="text-muted-foreground mt-1">
          Platform admins and per-memorial-site admins, in one place. Toggle platform access, or
          add / change / remove a user&apos;s role on any memorial site.
        </p>
      </div>

      <AdminsManagementClient
        users={users}
        currentUserId={user.id}
        viewerPlatformRoles={viewerRoles}
        sitePickerOptions={sitePickerOptions}
        loadError={loadError}
      />
    </div>
  )
}
