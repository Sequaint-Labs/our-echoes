// Pure ESM core for `family_only` content visibility checks.
// Mirrors `public.can_view_family_content(actor_id, target_site_id)` in Postgres RLS:
// - Ordinary `contributor` rows (even with `is_unmoderated = true`) NEVER grant `family_only` access.
// - Suspended site memberships (`suspended_at != null`) and suspended profiles (`is_suspended = true`) are denied.
// - Active Platform Owner / Platform Admin, active Memorial Admin on the site, or active `is_family = true` members are allowed.

function isMissingRelationOrColumn(error) {
  if (!error || typeof error !== "object") return false
  const code = typeof error.code === "string" ? error.code : ""
  const message = typeof error.message === "string" ? error.message : ""
  return (
    code === "PGRST205" ||
    code === "42P01" ||
    code === "42703" ||
    message.includes("schema cache") ||
    message.includes("does not exist")
  )
}

/**
 * @param {{
 *   userId?: string | null,
 *   siteId?: string | null,
 *   isProfileSuspended?: boolean,
 *   platformMemberships?: Array<{ role?: string | null, suspended_at?: string | null }>,
 *   siteMemberships?: Array<{ site_id?: string, role?: string | null, is_family?: boolean | null, is_unmoderated?: boolean | null, suspended_at?: string | null }>,
 * }} [params]
 */
export function evaluateFamilyContentVisibility({
  userId,
  siteId,
  isProfileSuspended = false,
  platformMemberships = [],
  siteMemberships = [],
} = {}) {
  if (typeof userId !== "string" || !userId.trim()) return false
  if (isProfileSuspended === true) return false

  const isPlatformManager = (platformMemberships ?? []).some(
    (pm) =>
      pm &&
      !pm.suspended_at &&
      (pm.role === "platform_owner" || pm.role === "platform_admin"),
  )
  if (isPlatformManager) return true

  if (typeof siteId !== "string" || !siteId.trim()) return false

  return (siteMemberships ?? []).some((sm) => {
    if (!sm) return false
    if (sm.site_id !== undefined && sm.site_id !== siteId) return false
    if (sm.suspended_at !== null && sm.suspended_at !== undefined) return false
    if (sm.role === "memorial_admin" || sm.role === "memorial_owner") return true
    if (sm.is_family === true) return true
    return false
  })
}

export async function canUserViewFamilyContentWithDeps({
  supabase,
  userId,
  siteId,
}) {
  if (typeof userId !== "string" || !userId.trim()) return false

  const [profileRes, platformRes, siteRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("is_suspended")
      .eq("id", userId)
      .maybeSingle(),
    supabase
      .from("platform_memberships")
      .select("role, suspended_at")
      .eq("user_id", userId),
    siteId
      ? supabase
          .from("site_memberships")
          .select("site_id, role, is_family, suspended_at")
          .eq("user_id", userId)
          .eq("site_id", siteId)
      : Promise.resolve({ data: [], error: null }),
  ])

  const isProfileSuspended =
    !profileRes?.error && profileRes?.data?.is_suspended === true

  let platformMemberships = []
  if (!platformRes?.error) {
    platformMemberships = platformRes?.data ?? []
  } else if (!isMissingRelationOrColumn(platformRes.error)) {
    throw platformRes.error
  }

  let siteMemberships = []
  if (!siteRes?.error) {
    siteMemberships = siteRes?.data ?? []
  } else if (!isMissingRelationOrColumn(siteRes.error)) {
    throw siteRes.error
  }

  return evaluateFamilyContentVisibility({
    userId,
    siteId,
    isProfileSuspended,
    platformMemberships,
    siteMemberships,
  })
}
