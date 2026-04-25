import type { SupabaseClient } from "@supabase/supabase-js"
import type { MemorialRole } from "@/lib/authz/roles"

export type ContributionModerationStatus = "pending" | "approved"

/**
 * Site admins and family members skip the moderation queue for their own
 * uploads, edits, and comments.
 */
export async function moderationStatusForUser(
  supabase: SupabaseClient,
  userId: string,
  siteId?: string | null,
): Promise<ContributionModerationStatus> {
  if (siteId) {
    const { data: memberships, error } = await supabase
      .from("site_memberships")
      .select("role")
      .eq("user_id", userId)
      .eq("site_id", siteId)

    if (!error && memberships) {
      const elevatedRoles: MemorialRole[] = ["memorial_owner", "memorial_admin"]
      const canBypass = memberships.some((membership) =>
        elevatedRoles.includes(membership.role as MemorialRole),
      )
      if (canBypass) return "approved"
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
