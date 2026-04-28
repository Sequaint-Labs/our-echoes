"use server"

import { createAdminClient } from "@/lib/supabase/admin"

/**
 * Ensures the given user has at least a `contributor` membership on the site.
 * No-ops if a membership row already exists (avoids downgrading admins).
 * Uses the service-role client so RLS doesn't block the upsert.
 */
export async function ensureContributorMembership(
  userId: string,
  siteId: string,
): Promise<void> {
  const admin = createAdminClient()

  const { data: existing } = await admin
    .from("site_memberships")
    .select("role")
    .eq("site_id", siteId)
    .eq("user_id", userId)
    .maybeSingle()

  if (existing) return

  await admin.from("site_memberships").insert({
    site_id: siteId,
    user_id: userId,
    role: "contributor",
  })
}
