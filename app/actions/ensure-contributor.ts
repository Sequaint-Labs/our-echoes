"use server"

import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { ensureContributorMembershipWithDeps } from "./ensure-contributor-core.mjs"

export type EnsureContributorResult =
  | { ok: true; created: boolean }
  | { ok: false; error: string }

/**
 * Verifies the caller's session and suspension status before ensuring at least a
 * `contributor` membership on `siteId`. Existing memberships are left untouched
 * so `memorial_admin` roles and per-site flags are never downgraded.
 */
export async function ensureContributorMembership(
  userId: string,
  siteId: string,
): Promise<EnsureContributorResult> {
  const supabase = await createClient()
  const result = await ensureContributorMembershipWithDeps(
    {
      authClient: supabase,
      adminClientFactory: () => createAdminClient(),
    },
    { userId, siteId },
  )
  return result as EnsureContributorResult
}
