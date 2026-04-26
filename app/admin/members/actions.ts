"use server"

import { headers } from "next/headers"
import { revalidatePath } from "next/cache"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { logActivity } from "@/lib/activity-log"
import {
  addOrUpdateSiteMemberWithDeps,
  reinstateSiteMemberWithDeps,
  removeSiteMemberWithDeps,
  resetSiteMemberPasswordWithDeps,
  sendSiteMemberMagicLinkWithDeps,
  setSiteMemberFamilyWithDeps,
  setSiteMemberUnmoderatedWithDeps,
  suspendSiteMemberWithDeps,
  updateSiteMemberNameWithDeps,
} from "./site-member-lifecycle.mjs"

export type SiteMemberRole = "memorial_admin" | "contributor"

export type SiteMemberResult =
  | { ok: true; targetUserId: string; role?: SiteMemberRole; createdTempPassword?: string | null }
  | { ok: false; error: string }

export type ResetPasswordResult =
  | { ok: true; targetUserId: string; tempPassword: string }
  | { ok: false; error: string }

export type SendMagicLinkResult =
  | { ok: true; email: string }
  | { ok: false; error: string }

export type UpdateNameResult =
  | { ok: true; targetUserId: string; fullName: string | null }
  | { ok: false; error: string }

function buildDeps() {
  return {
    adminClientFactory: () => createAdminClient(),
    logActivity: (params: Parameters<typeof logActivity>[0]) => logActivity(params),
  }
}

export type AddSiteMemberInput = {
  siteId: string
  email?: string
  targetUserId?: string
  role: SiteMemberRole
  fullName?: string
}

export async function addSiteMember(input: AddSiteMemberInput): Promise<SiteMemberResult> {
  const supabase = await createClient()
  const result = (await addOrUpdateSiteMemberWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as SiteMemberResult
  if (result.ok) revalidatePath("/admin/members")
  return result
}

export type ChangeSiteMemberRoleInput = {
  siteId: string
  targetUserId: string
  role: SiteMemberRole
}

export async function changeSiteMemberRole(
  input: ChangeSiteMemberRoleInput,
): Promise<SiteMemberResult> {
  const supabase = await createClient()
  const result = (await addOrUpdateSiteMemberWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as SiteMemberResult
  if (result.ok) revalidatePath("/admin/members")
  return result
}

export async function removeSiteMember(
  siteId: string,
  targetUserId: string,
): Promise<SiteMemberResult> {
  const supabase = await createClient()
  const result = (await removeSiteMemberWithDeps(
    { authClient: supabase, ...buildDeps() },
    { siteId, targetUserId },
  )) as SiteMemberResult
  if (result.ok) revalidatePath("/admin/members")
  return result
}

export type UpdateSiteMemberNameInput = {
  siteId: string
  targetUserId: string
  fullName: string
}

export async function updateSiteMemberName(
  input: UpdateSiteMemberNameInput,
): Promise<UpdateNameResult> {
  const supabase = await createClient()
  const result = (await updateSiteMemberNameWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as UpdateNameResult
  if (result.ok) revalidatePath("/admin/members")
  return result
}

export async function resetSiteMemberPassword(
  siteId: string,
  targetUserId: string,
): Promise<ResetPasswordResult> {
  const supabase = await createClient()
  const result = (await resetSiteMemberPasswordWithDeps(
    { authClient: supabase, ...buildDeps() },
    { siteId, targetUserId },
  )) as ResetPasswordResult
  if (result.ok) revalidatePath("/admin/members")
  return result
}

export type SetFamilyResult =
  | {
      ok: true
      targetUserId: string
      isFamily: boolean
      role: SiteMemberRole | null
      createdMembership: boolean
    }
  | { ok: false; error: string }

export async function setSiteMemberFamily(
  siteId: string,
  targetUserId: string,
  isFamily: boolean,
): Promise<SetFamilyResult> {
  const supabase = await createClient()
  const result = (await setSiteMemberFamilyWithDeps(
    { authClient: supabase, ...buildDeps() },
    { siteId, targetUserId, isFamily },
  )) as SetFamilyResult
  if (result.ok) revalidatePath("/admin/members")
  return result
}

export type SetUnmoderatedResult =
  | {
      ok: true
      targetUserId: string
      isUnmoderated: boolean
      role: SiteMemberRole | null
      createdMembership: boolean
    }
  | { ok: false; error: string }

export async function setSiteMemberUnmoderated(
  siteId: string,
  targetUserId: string,
  isUnmoderated: boolean,
): Promise<SetUnmoderatedResult> {
  const supabase = await createClient()
  const result = (await setSiteMemberUnmoderatedWithDeps(
    { authClient: supabase, ...buildDeps() },
    { siteId, targetUserId, isUnmoderated },
  )) as SetUnmoderatedResult
  if (result.ok) revalidatePath("/admin/members")
  return result
}

export type SuspendSiteMemberResult =
  | {
      ok: true
      targetUserId: string
      suspended: boolean
      role: SiteMemberRole | null
      autoCreatedMembership: boolean
    }
  | { ok: false; error: string }

export async function suspendSiteMember(
  siteId: string,
  targetUserId: string,
): Promise<SuspendSiteMemberResult> {
  const supabase = await createClient()
  const result = (await suspendSiteMemberWithDeps(
    { authClient: supabase, ...buildDeps() },
    { siteId, targetUserId },
  )) as SuspendSiteMemberResult
  if (result.ok) revalidatePath("/admin/members")
  return result
}

export async function reinstateSiteMember(
  siteId: string,
  targetUserId: string,
): Promise<SuspendSiteMemberResult> {
  const supabase = await createClient()
  const result = (await reinstateSiteMemberWithDeps(
    { authClient: supabase, ...buildDeps() },
    { siteId, targetUserId },
  )) as SuspendSiteMemberResult
  if (result.ok) revalidatePath("/admin/members")
  return result
}

export async function sendSiteMemberMagicLink(
  siteId: string,
  targetUserId: string,
): Promise<SendMagicLinkResult> {
  const supabase = await createClient()
  const h = await headers()
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? ""
  const proto =
    h.get("x-forwarded-proto") ?? (host.includes("localhost") ? "http" : "https")
  const redirectTo = host ? `${proto}://${host}/auth/callback` : undefined
  const result = (await sendSiteMemberMagicLinkWithDeps(
    { authClient: supabase, ...buildDeps() },
    { siteId, targetUserId, redirectTo },
  )) as SendMagicLinkResult
  return result
}
