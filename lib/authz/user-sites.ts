import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"
import { createAdminClient } from "@/lib/supabase/admin"
import { canManagePlatform, type MemorialRole, type PlatformRole } from "./roles"
import { getPlatformRolesForUser } from "./memberships"

type AnySupabaseClient = SupabaseClient<any, "public", any>

export type UserSiteMembership = {
  site_id: string
  slug: string
  name: string
  is_active: boolean
  role: MemorialRole
}

export type AccessibleSitesResult = {
  platformRoles: PlatformRole[]
  isPlatformManager: boolean
  memorialMemberships: UserSiteMembership[]
}

const MANAGE_ROLES: MemorialRole[] = ["memorial_owner", "memorial_admin"]

function relationMissing(error: unknown, name: string): boolean {
  if (!error || typeof error !== "object") return false
  const message = "message" in error && typeof error.message === "string" ? error.message : ""
  const code = "code" in error && typeof error.code === "string" ? error.code : ""
  return (
    code === "PGRST205"
    || message.includes(name)
    || message.includes("schema cache")
    || message.includes("does not exist")
  )
}

function normalizeMemorialRole(value: string): MemorialRole | null {
  if (value === "memorial_owner" || value === "memorial_admin" || value === "contributor") {
    return value
  }
  return null
}

/**
 * Returns the user's platform role context plus any memorial sites where they
 * hold a non-visitor membership. Uses the admin client so it works
 * independently of memorial RLS predicates. Caller must already be authenticated.
 */
export async function getAccessibleSitesForUser(
  supabase: AnySupabaseClient,
  userId: string,
): Promise<AccessibleSitesResult> {
  const platformRoles = await getPlatformRolesForUser(supabase, userId)
  const isPlatformManager = canManagePlatform(platformRoles)

  let memberships: UserSiteMembership[] = []
  try {
    const admin = createAdminClient()
    const { data, error } = await admin
      .from("site_memberships")
      .select("role, sites(id, slug, name, is_active)")
      .eq("user_id", userId)

    if (error) {
      if (!relationMissing(error, "site_memberships")) throw error
    } else {
      for (const row of data ?? []) {
        const role = normalizeMemorialRole(String(row.role))
        const siteRel = row.sites as
          | { id: string; slug: string; name: string; is_active: boolean }
          | Array<{ id: string; slug: string; name: string; is_active: boolean }>
          | null
        const site = Array.isArray(siteRel) ? siteRel[0] ?? null : siteRel
        if (!role || !site) continue
        memberships.push({
          site_id: site.id,
          slug: site.slug,
          name: site.name,
          is_active: site.is_active,
          role,
        })
      }
    }
  } catch {
    memberships = []
  }

  return {
    platformRoles,
    isPlatformManager,
    memorialMemberships: memberships,
  }
}

/**
 * Returns the memorial sites where the user can manage content
 * (memorial_owner or memorial_admin).
 */
export function filterManageableMemorialSites(
  memberships: readonly UserSiteMembership[],
): UserSiteMembership[] {
  return memberships.filter((m) => MANAGE_ROLES.includes(m.role))
}
