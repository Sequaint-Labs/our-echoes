"use server"

import { revalidatePath } from "next/cache"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { hasMemorialManagementRole, hasPlatformManagementRole } from "@/lib/authz/memberships"
import { logActivity } from "@/lib/activity-log"
import {
  redeemFamilyInviteWithDeps,
  signFamilyInviteToken,
} from "@/lib/invites/family-invite-core.mjs"

function getInviteSecret(): string {
  return (
    process.env.FAMILY_INVITE_SECRET
    || process.env.SITE_ACCESS_COOKIE_SECRET
    || process.env.SUPABASE_SERVICE_ROLE_KEY
    || "ourechoes-dev-family-invite-secret"
  )
}

function buildTenantJoinUrl(siteSlug: string, token: string): string {
  return `https://${siteSlug}.ourechoes.org/join-family?token=${encodeURIComponent(token)}`
}

async function getCurrentInviteVersion(siteId: string): Promise<number> {
  const admin = createAdminClient()
  const { data } = await admin
    .from("site_settings")
    .select("value")
    .eq("site_id", siteId)
    .eq("key", "family_invite_version")
    .maybeSingle()

  const parsed = Number(data?.value ?? 1)
  return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : 1
}

export async function getFamilyInviteUrlAction(input: {
  siteId: string
  siteSlug: string
}): Promise<{ ok: true; url: string; version: number } | { ok: false; error: string }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: "You must be signed in." }

  const [isPlatform, isMemorialAdmin] = await Promise.all([
    hasPlatformManagementRole(supabase, user.id),
    hasMemorialManagementRole(supabase, user.id, input.siteId),
  ])
  if (!isPlatform && !isMemorialAdmin) {
    return { ok: false, error: "Only Memorial Admins can copy family invite links." }
  }

  const version = await getCurrentInviteVersion(input.siteId)
  const token = signFamilyInviteToken({
    siteId: input.siteId,
    version,
    secret: getInviteSecret(),
  })

  return {
    ok: true,
    url: buildTenantJoinUrl(input.siteSlug, token),
    version,
  }
}

export async function rotateFamilyInviteUrlAction(input: {
  siteId: string
  siteSlug: string
}): Promise<{ ok: true; url: string; version: number } | { ok: false; error: string }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: "You must be signed in." }

  const [isPlatform, isMemorialAdmin] = await Promise.all([
    hasPlatformManagementRole(supabase, user.id),
    hasMemorialManagementRole(supabase, user.id, input.siteId),
  ])
  if (!isPlatform && !isMemorialAdmin) {
    return { ok: false, error: "Only Memorial Admins can reset family invite links." }
  }

  const currentVersion = await getCurrentInviteVersion(input.siteId)
  const nextVersion = currentVersion + 1
  const admin = createAdminClient()
  const { error } = await admin.from("site_settings").upsert(
    {
      site_id: input.siteId,
      key: "family_invite_version",
      value: String(nextVersion),
      description: "Active version for reusable family invitation links",
    },
    { onConflict: "site_id,key" },
  )

  if (error) {
    return { ok: false, error: `Could not reset invite link: ${error.message}` }
  }

  const token = signFamilyInviteToken({
    siteId: input.siteId,
    version: nextVersion,
    secret: getInviteSecret(),
  })

  return {
    ok: true,
    url: buildTenantJoinUrl(input.siteSlug, token),
    version: nextVersion,
  }
}

export async function redeemFamilyInviteAction(input: {
  siteId: string
  token: string
}): Promise<{ ok: true; siteSlug: string } | { ok: false; error: string }> {
  const supabase = await createClient()
  const result = (await redeemFamilyInviteWithDeps(
    {
      authClient: supabase,
      adminClientFactory: () => createAdminClient(),
      secret: getInviteSecret(),
      logActivity: (params: Parameters<typeof logActivity>[0]) => logActivity(params),
    },
    input,
  )) as { ok: true; siteSlug: string } | { ok: false; error: string }

  if (result.ok) {
    revalidatePath("/", "layout")
    revalidatePath("/admin/members")
  }
  return result
}
