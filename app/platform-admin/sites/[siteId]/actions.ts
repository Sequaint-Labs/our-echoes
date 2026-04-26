"use server"

import { revalidatePath } from "next/cache"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { logActivity } from "@/lib/activity-log"
import {
  addSiteMemberWithDeps,
  changeSiteMemberRoleWithDeps,
  removeSiteMemberWithDeps,
  transferSiteOwnershipWithDeps,
} from "../site-membership-lifecycle.mjs"

export type SiteMembershipResult =
  | {
      ok: true
      siteId?: string
      targetUserId?: string
      role?: string
      previousRole?: string | null
      removedRole?: string | null
      alreadyMember?: boolean
      createdTempPassword?: string | null
      fromUserId?: string
      toUserId?: string
      newFromRole?: string
    }
  | { ok: false; error: string }

function buildDeps() {
  return {
    adminClientFactory: () => createAdminClient(),
    logActivity: (params: Parameters<typeof logActivity>[0]) => logActivity(params),
  }
}

function revalidateSite(siteId: string | undefined) {
  revalidatePath("/platform-admin/sites")
  if (siteId) revalidatePath(`/platform-admin/sites/${siteId}`)
}

export async function addSiteMember(input: {
  siteId: string
  email?: string
  targetUserId?: string
  role: "memorial_owner" | "memorial_admin" | "contributor"
}): Promise<SiteMembershipResult> {
  const supabase = await createClient()
  const result = (await addSiteMemberWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as SiteMembershipResult
  if (result.ok) revalidateSite(input.siteId)
  return result
}

export async function changeSiteMemberRole(input: {
  siteId: string
  targetUserId: string
  role: "memorial_owner" | "memorial_admin" | "contributor"
}): Promise<SiteMembershipResult> {
  const supabase = await createClient()
  const result = (await changeSiteMemberRoleWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as SiteMembershipResult
  if (result.ok) revalidateSite(input.siteId)
  return result
}

export async function removeSiteMember(input: {
  siteId: string
  targetUserId: string
}): Promise<SiteMembershipResult> {
  const supabase = await createClient()
  const result = (await removeSiteMemberWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as SiteMembershipResult
  if (result.ok) revalidateSite(input.siteId)
  return result
}

export async function transferSiteOwnership(input: {
  siteId: string
  fromUserId: string
  toUserId: string
}): Promise<SiteMembershipResult> {
  const supabase = await createClient()
  const result = (await transferSiteOwnershipWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as SiteMembershipResult
  if (result.ok) revalidateSite(input.siteId)
  return result
}
