import type { SupabaseClient } from "@supabase/supabase-js"
import type { MemorialRole } from "@/lib/authz/roles"

export type ContributionModerationStatus = "pending" | "approved"

/**
 * Compute the moderation status that should apply to a piece of content
 * authored by `userId` against the active site `siteId`.
 *
 * Bypass rules (any one is enough -> "approved"):
 * 1. The caller has `is_unmoderated = true` on this site (per-user flag).
 * 2. The caller has `is_family = true` on this site.
 * 3. The caller has `role = 'memorial_admin'` on this site.
 *
 * Otherwise -> "pending" (queued for moderation review).
 *
 * Falls back to legacy `profiles.is_admin` / `profiles.is_family` flags for
 * pre-multisite databases or when no site context is available.
 */
export async function moderationStatusForUser(
  supabase: SupabaseClient,
  userId: string,
  siteId?: string | null,
): Promise<ContributionModerationStatus> {
  const { data: platformMemberships } = await supabase
    .from("platform_memberships")
    .select("role, suspended_at")
    .eq("user_id", userId)

  const isPlatformManager = (platformMemberships ?? []).some(
    (pm) =>
      !pm.suspended_at &&
      (pm.role === "platform_owner" || pm.role === "platform_admin"),
  )
  if (isPlatformManager) return "approved"

  if (siteId) {
    const { data: memberships, error } = await supabase
      .from("site_memberships")
      .select("role, is_family, is_unmoderated, suspended_at")
      .eq("user_id", userId)
      .eq("site_id", siteId)

    if (!error && memberships) {
      const elevatedRoles: MemorialRole[] = ["memorial_admin"]
      const canBypass = memberships.some((m) => {
        if (m.suspended_at) return false
        if (m.is_unmoderated === true) return true
        if (m.is_family === true) return true
        const normalizedRole =
          m.role === "memorial_owner" ? "memorial_admin" : (m.role as string)
        return elevatedRoles.includes(normalizedRole as MemorialRole)
      })
      return canBypass ? "approved" : "pending"
    }
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_admin, is_family")
    .eq("id", userId)
    .single()

  if (profile?.is_admin || profile?.is_family) return "approved"
  return "pending"
}
