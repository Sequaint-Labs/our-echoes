"use server"

import { revalidatePath } from "next/cache"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { logActivity } from "@/lib/activity-log"
import {
  addSiteMemberWithDeps,
  changeSiteMemberRoleWithDeps,
  removeSiteMemberWithDeps,
} from "../sites/site-membership-lifecycle.mjs"

// The platform-admin and per-user lifecycle actions (add/suspend/reinstate/
// remove platform admin, set password, edit name, delete user, preview
// deletion) live in `app/platform-admin/users/actions.ts` and are reused
// directly by the new client. We only need to add cross-site membership
// wrappers here that revalidate the unified `/platform-admin/admins`
// route on success.
//
// The underlying lifecycle authorizes Platform Owner / Platform Admin via
// `platform_memberships` (active, not suspended) and never trusts
// client-supplied roles. Activity logs are emitted by the lifecycle with
// `details.initiatedBy = "platform"` so platform-driven changes are
// distinguishable from per-memorial admin changes that originate at
// `/admin/members`.

export type SiteMembershipResult =
  | {
      ok: true
      siteId?: string
      targetUserId?: string
      role?: "memorial_owner" | "memorial_admin" | "contributor"
      previousRole?: "memorial_owner" | "memorial_admin" | "contributor" | null
      removedRole?: "memorial_owner" | "memorial_admin" | "contributor" | null
      alreadyMember?: boolean
      createdTempPassword?: string | null
    }
  | { ok: false; error: string }

function buildDeps() {
  return {
    adminClientFactory: () => createAdminClient(),
    logActivity: (params: Parameters<typeof logActivity>[0]) => logActivity(params),
  }
}

function revalidateAll(siteId?: string) {
  revalidatePath("/platform-admin/admins")
  revalidatePath("/platform-admin/users") // legacy route still serves a redirect
  revalidatePath("/platform-admin/sites")
  if (siteId) revalidatePath(`/platform-admin/sites/${siteId}`)
}

export async function addUserToSiteAsPlatformAdmin(input: {
  siteId: string
  targetUserId?: string
  email?: string
  role: "memorial_owner" | "memorial_admin" | "contributor"
}): Promise<SiteMembershipResult> {
  const supabase = await createClient()
  const result = (await addSiteMemberWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as SiteMembershipResult
  if (result.ok) revalidateAll(input.siteId)
  return result
}

export async function changeUserSiteRoleAsPlatformAdmin(input: {
  siteId: string
  targetUserId: string
  role: "memorial_owner" | "memorial_admin" | "contributor"
}): Promise<SiteMembershipResult> {
  const supabase = await createClient()
  const result = (await changeSiteMemberRoleWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as SiteMembershipResult
  if (result.ok) revalidateAll(input.siteId)
  return result
}

export async function removeUserFromSiteAsPlatformAdmin(input: {
  siteId: string
  targetUserId: string
}): Promise<SiteMembershipResult> {
  const supabase = await createClient()
  const result = (await removeSiteMemberWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as SiteMembershipResult
  if (result.ok) revalidateAll(input.siteId)
  return result
}
