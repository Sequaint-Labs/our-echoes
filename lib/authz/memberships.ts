import type { SupabaseClient } from "@supabase/supabase-js"
import { canManageMemorial, canManagePlatform, type MemorialRole, type PlatformRole } from "./roles.ts"

type AnySupabaseClient = SupabaseClient<any, "public", any>

function relationMissing(error: unknown, relationName: string): boolean {
  if (!error || typeof error !== "object") return false
  const message = "message" in error && typeof error.message === "string" ? error.message : ""
  const code = "code" in error && typeof error.code === "string" ? error.code : ""
  return (
    code === "PGRST205"
    || message.includes(relationName)
    || message.includes("schema cache")
    || message.includes("does not exist")
  )
}

function normalizePlatformRole(value: string): PlatformRole | null {
  if (value === "platform_owner" || value === "platform_admin") return value
  return null
}

function normalizeMemorialRole(value: string): MemorialRole | null {
  // Tolerate the legacy `memorial_owner` literal for the brief window where a
  // freshly-deployed build can run against a not-yet-migrated database. Once
  // 20260427100000_collapse_memorial_owner_and_add_unmoderated.sql lands no
  // such rows exist, but normalising defensively keeps tests + dev mirrors
  // working.
  if (value === "memorial_owner") return "memorial_admin"
  if (value === "memorial_admin" || value === "contributor") {
    return value
  }
  return null
}

async function getLegacyPlatformRoleFallback(
  supabase: AnySupabaseClient,
  userId: string,
): Promise<PlatformRole[]> {
  const { data: profileFallback } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", userId)
    .maybeSingle()

  return profileFallback?.is_admin ? ["platform_admin"] : []
}

export async function getPlatformRolesForUser(
  supabase: AnySupabaseClient,
  userId: string,
): Promise<PlatformRole[]> {
  let { data, error } = await supabase
    .from("platform_memberships")
    .select("role, suspended_at")
    .eq("user_id", userId)

  // Pre-phase11 databases don't have `suspended_at` yet; retry without it.
  if (error && relationMissing(error, "suspended_at")) {
    const retry = await supabase
      .from("platform_memberships")
      .select("role")
      .eq("user_id", userId)
    data = (retry.data ?? []).map((r) => ({ ...r, suspended_at: null })) as typeof data
    error = retry.error
  }

  if (error) {
    if (!relationMissing(error, "platform_memberships")) {
      throw error
    }
    return getLegacyPlatformRoleFallback(supabase, userId)
  }

  const platformRoles = (data ?? [])
    .filter((row) => !row.suspended_at)
    .map((row) => normalizePlatformRole(String(row.role)))
    .filter((role): role is PlatformRole => role !== null)

  if (platformRoles.length > 0) {
    return platformRoles
  }

  // Backwards-compatible fallback for users that still rely on legacy profile flags.
  return getLegacyPlatformRoleFallback(supabase, userId)
}

export async function getSiteRolesForUser(
  supabase: AnySupabaseClient,
  userId: string,
  siteId: string,
): Promise<MemorialRole[]> {
  const { data, error } = await supabase
    .from("site_memberships")
    .select("role")
    .eq("user_id", userId)
    .eq("site_id", siteId)

  if (error) {
    if (!relationMissing(error, "site_memberships")) {
      throw error
    }

    // Fallback for pre-phase3 databases.
    const { data: profileFallback } = await supabase
      .from("profiles")
      .select("is_admin, is_family")
      .eq("id", userId)
      .maybeSingle()

    if (profileFallback?.is_admin) return ["memorial_admin"]
    if (profileFallback?.is_family) return ["contributor"]
    return []
  }

  return (data ?? [])
    .map((row) => normalizeMemorialRole(String(row.role)))
    .filter((role): role is MemorialRole => role !== null)
}

export async function hasPlatformManagementRole(
  supabase: AnySupabaseClient,
  userId: string,
): Promise<boolean> {
  const platformRoles = await getPlatformRolesForUser(supabase, userId)
  return canManagePlatform(platformRoles)
}

export async function hasMemorialManagementRole(
  supabase: AnySupabaseClient,
  userId: string,
  siteId: string,
): Promise<boolean> {
  const memorialRoles = await getSiteRolesForUser(supabase, userId, siteId)
  return canManageMemorial(memorialRoles)
}
