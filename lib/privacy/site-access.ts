"use server"

import { cookies } from "next/headers"
import { revalidatePath } from "next/cache"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { logActivity } from "@/lib/activity-log"
import type { SiteAccessMode, SiteRecord } from "@/lib/tenancy/site-resolver"
import {
  DEFAULT_PASSCODE_COOKIE_TTL_MS,
  getPasscodeCookieName,
  normalizeSiteAccessMode,
  privacyErrorMessage,
  signSitePasscodeCookie,
  updateSitePrivacySettingsWithDeps,
  verifySitePasscode,
  verifySitePasscodeCookie,
} from "./site-access-core.mjs"

export type SitePrivacySettingsSnapshot = {
  accessMode: SiteAccessMode
  hasPasscode: boolean
  searchIndexingEnabled: boolean
  contributionsClosed: boolean
  backupStewardEmail: string | null
  disputeHoldAt: string | null
  disputeHoldReason: string | null
}

function getCookieSigningSecret(): string {
  return (
    process.env.SITE_ACCESS_COOKIE_SECRET
    || process.env.SUPABASE_SERVICE_ROLE_KEY
    || "ourechoes-dev-passcode-secret"
  )
}

export async function getSitePrivacySettings(
  siteId: string,
): Promise<SitePrivacySettingsSnapshot> {
  const admin = createAdminClient()

  let siteRow: {
    access_mode?: string | null
    access_passcode_hash?: string | null
    contributions_closed?: boolean | null
    backup_steward_email?: string | null
    dispute_hold_at?: string | null
    dispute_hold_reason?: string | null
  } | null = null

  const siteRes = await admin
    .from("sites")
    .select(
      "access_mode, access_passcode_hash, contributions_closed, backup_steward_email, dispute_hold_at, dispute_hold_reason",
    )
    .eq("id", siteId)
    .maybeSingle()

  if (!siteRes.error && siteRes.data) {
    siteRow = siteRes.data
  }

  const settingRes = await admin
    .from("site_settings")
    .select("value")
    .eq("site_id", siteId)
    .eq("key", "search_indexing_enabled")
    .maybeSingle()

  const accessMode = (normalizeSiteAccessMode(siteRow?.access_mode) ?? "public") as SiteAccessMode
  const searchIndexingEnabled =
    accessMode === "public"
    && String(settingRes.data?.value ?? "").trim().toLowerCase() === "true"

  return {
    accessMode,
    hasPasscode: Boolean(siteRow?.access_passcode_hash),
    searchIndexingEnabled,
    contributionsClosed: siteRow?.contributions_closed === true,
    backupStewardEmail: siteRow?.backup_steward_email ?? null,
    disputeHoldAt: siteRow?.dispute_hold_at ?? null,
    disputeHoldReason: siteRow?.dispute_hold_reason ?? null,
  }
}

export async function hasUnlockedSitePasscodeCookie(site: SiteRecord): Promise<boolean> {
  if (!site.access_passcode_hash) return false
  const cookieStore = await cookies()
  const cookieName = getPasscodeCookieName(site.id)
  const rawToken = cookieStore.get(cookieName)?.value ?? ""
  if (!rawToken) return false
  return verifySitePasscodeCookie({
    token: rawToken,
    siteId: site.id,
    passcodeHash: site.access_passcode_hash,
    secret: getCookieSigningSecret(),
  })
}

export type UnlockPasscodeResult = { ok: true } | { ok: false; error: string }

export async function unlockSiteWithPasscodeAction(input: {
  siteId: string
  passcode: string
}): Promise<UnlockPasscodeResult> {
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  const passcode = typeof input?.passcode === "string" ? input.passcode.trim() : ""
  if (!siteId || !passcode) {
    return { ok: false, error: privacyErrorMessage("incorrect_passcode") }
  }

  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
  } catch {
    return { ok: false, error: privacyErrorMessage("service_unavailable") }
  }

  const { data: site, error } = await admin
    .from("sites")
    .select("id, slug, access_mode, access_passcode_hash")
    .eq("id", siteId)
    .maybeSingle()

  if (error || !site || !site.access_passcode_hash) {
    return { ok: false, error: privacyErrorMessage("incorrect_passcode") }
  }

  const matched = verifySitePasscode(passcode, site.access_passcode_hash)
  if (!matched) {
    return { ok: false, error: privacyErrorMessage("incorrect_passcode") }
  }

  const token = signSitePasscodeCookie({
    siteId: site.id,
    passcodeHash: site.access_passcode_hash,
    secret: getCookieSigningSecret(),
    ttlMs: DEFAULT_PASSCODE_COOKIE_TTL_MS,
  })

  const cookieStore = await cookies()
  cookieStore.set(getPasscodeCookieName(site.id), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(DEFAULT_PASSCODE_COOKIE_TTL_MS / 1000),
  })

  revalidatePath("/", "layout")
  return { ok: true }
}

export type UpdateSitePrivacyResult =
  | {
      ok: true
      siteId: string
      slug: string
      accessMode: SiteAccessMode
      hasPasscode: boolean
      searchIndexingEnabled: boolean
      contributionsClosed: boolean
      backupStewardEmail: string | null
    }
  | { ok: false; error: string }

export async function updateSitePrivacySettingsAction(input: {
  siteId: string
  accessMode: SiteAccessMode
  newPasscode?: string
  searchIndexingEnabled: boolean
  contributionsClosed: boolean
  backupStewardEmail?: string
}): Promise<UpdateSitePrivacyResult> {
  const supabase = await createClient()
  const result = (await updateSitePrivacySettingsWithDeps(
    {
      authClient: supabase,
      adminClientFactory: () => createAdminClient(),
      logActivity: (params: Parameters<typeof logActivity>[0]) => logActivity(params),
    },
    input,
  )) as UpdateSitePrivacyResult

  if (result.ok) {
    revalidatePath("/admin/site-settings")
    revalidatePath("/", "layout")
  }

  return result
}
