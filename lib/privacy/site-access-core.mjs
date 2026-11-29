import {
  createHash,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto"

export const VALID_ACCESS_MODES = Object.freeze([
  "public",
  "unlisted",
  "passcode",
  "members_only",
])

export const PASSCODE_MIN_LENGTH = 4
export const PASSCODE_MAX_LENGTH = 64
export const DEFAULT_PASSCODE_COOKIE_TTL_MS = 30 * 24 * 60 * 60 * 1000

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const ERROR_MESSAGES = {
  not_authenticated: "You must be signed in.",
  forbidden: "Only a Memorial Admin or Platform Admin can update privacy settings.",
  dispute_hold:
    "This memorial is currently under a Platform Admin dispute hold. Privacy and stewardship settings are temporarily frozen while our team reviews.",
  invalid_site: "A target site id is required.",
  site_not_found: "Memorial site was not found.",
  invalid_access_mode:
    "Access mode must be public, unlisted, passcode, or members_only.",
  passcode_required:
    "Please enter a passcode (4–64 characters) before enabling passcode protection.",
  invalid_passcode: "Passcode must be between 4 and 64 characters.",
  incorrect_passcode: "That passcode did not match. Please check with the family and try again.",
  invalid_backup_email: "Backup steward email must be a valid email address.",
  service_unavailable: "Server is missing Supabase service role credentials.",
  supabase_error: "Failed to update privacy settings.",
}

export function privacyErrorMessage(code, detail) {
  if (code === "supabase_error" && detail) {
    return `Failed to update privacy settings: ${detail}`
  }
  return ERROR_MESSAGES[code] ?? "Failed to update privacy settings."
}

export function normalizeSiteAccessMode(value) {
  if (typeof value !== "string") return null
  const trimmed = value.trim().toLowerCase()
  return VALID_ACCESS_MODES.includes(trimmed) ? trimmed : null
}

export function hashSitePasscode(passcode, saltOverride) {
  if (typeof passcode !== "string") {
    throw new Error(ERROR_MESSAGES.invalid_passcode)
  }
  const normalized = passcode.trim()
  if (normalized.length < PASSCODE_MIN_LENGTH || normalized.length > PASSCODE_MAX_LENGTH) {
    throw new Error(ERROR_MESSAGES.invalid_passcode)
  }
  const salt =
    typeof saltOverride === "string" && saltOverride.length >= 16
      ? saltOverride
      : randomBytes(16).toString("hex")
  const derived = scryptSync(normalized, salt, 32).toString("hex")
  return `scrypt$${salt}$${derived}`
}

export function verifySitePasscode(passcode, storedHash) {
  if (typeof passcode !== "string" || typeof storedHash !== "string" || !storedHash) {
    return false
  }
  const normalized = passcode.trim()
  if (!normalized || normalized.length > PASSCODE_MAX_LENGTH) return false

  const parts = storedHash.split("$")
  if (parts.length !== 3) return false
  const [scheme, salt, expectedHex] = parts
  if (!salt || !expectedHex) return false

  try {
    let actualBuf
    if (scheme === "scrypt") {
      actualBuf = scryptSync(normalized, salt, 32)
    } else if (scheme === "sha256") {
      actualBuf = createHash("sha256").update(`${salt}:${normalized}`).digest()
    } else {
      return false
    }
    const expectedBuf = Buffer.from(expectedHex, "hex")
    if (actualBuf.length !== expectedBuf.length) return false
    return timingSafeEqual(actualBuf, expectedBuf)
  } catch {
    return false
  }
}

function computePasscodeHashFingerprint(passcodeHash) {
  return createHash("sha256")
    .update(String(passcodeHash ?? ""))
    .digest("hex")
    .slice(0, 16)
}

export function getPasscodeCookieName(siteId) {
  const safeId = String(siteId ?? "").replace(/[^a-zA-Z0-9_-]/g, "")
  return `oe_site_pin_${safeId}`
}

export function signSitePasscodeCookie({
  siteId,
  passcodeHash,
  secret,
  nowMs = Date.now(),
  ttlMs = DEFAULT_PASSCODE_COOKIE_TTL_MS,
}) {
  if (!siteId || !passcodeHash || !secret) {
    throw new Error("siteId, passcodeHash, and secret are required to sign passcode cookie")
  }
  const expMs = Math.floor(nowMs + Math.max(1000, ttlMs))
  const fingerprint = computePasscodeHashFingerprint(passcodeHash)
  const payload = `${siteId}.${fingerprint}.${expMs}`
  const sig = createHmac("sha256", String(secret)).update(payload).digest("hex")
  return `${expMs}.${fingerprint}.${sig}`
}

export function verifySitePasscodeCookie({
  token,
  siteId,
  passcodeHash,
  secret,
  nowMs = Date.now(),
}) {
  if (
    typeof token !== "string"
    || !token
    || !siteId
    || typeof passcodeHash !== "string"
    || !passcodeHash
    || !secret
  ) {
    return false
  }
  const parts = token.split(".")
  if (parts.length !== 3) return false
  const [expRaw, fingerprint, sigHex] = parts
  const expMs = Number(expRaw)
  if (!Number.isFinite(expMs) || expMs <= nowMs) return false

  const expectedFingerprint = computePasscodeHashFingerprint(passcodeHash)
  if (fingerprint !== expectedFingerprint) return false

  const payload = `${siteId}.${fingerprint}.${expMs}`
  const expectedSigHex = createHmac("sha256", String(secret)).update(payload).digest("hex")
  try {
    const actualBuf = Buffer.from(sigHex, "hex")
    const expectedBuf = Buffer.from(expectedSigHex, "hex")
    if (actualBuf.length !== expectedBuf.length) return false
    return timingSafeEqual(actualBuf, expectedBuf)
  } catch {
    return false
  }
}

export function evaluateSiteVisitorAccess({
  site,
  isPlatformAdmin = false,
  isSiteMember = false,
  hasValidPasscodeCookie = false,
}) {
  if (!site) return { allowed: true, reason: "no_site" }
  if (isPlatformAdmin || isSiteMember) {
    return { allowed: true, reason: "member_or_admin" }
  }

  const mode = normalizeSiteAccessMode(site.access_mode) ?? "public"
  if (mode === "public" || mode === "unlisted") {
    return { allowed: true, reason: mode }
  }

  if (mode === "passcode") {
    if (hasValidPasscodeCookie) {
      return { allowed: true, reason: "passcode_unlocked" }
    }
    return { allowed: false, gate: "passcode" }
  }

  return { allowed: false, gate: "members_only" }
}

export function canSubmitPublicContribution({
  site,
  isPlatformAdmin = false,
  isMemorialAdmin = false,
  isFamily = false,
}) {
  if (!site || site.contributions_closed !== true) {
    return { allowed: true }
  }
  if (isPlatformAdmin || isMemorialAdmin || isFamily) {
    return { allowed: true, bypassReason: "steward_or_family" }
  }
  return { allowed: false, reason: "archive_mode" }
}

function relationMissing(error) {
  if (!error || typeof error !== "object") return false
  const message = typeof error.message === "string" ? error.message : ""
  const code = typeof error.code === "string" ? error.code : ""
  return code === "PGRST205" || message.includes("schema cache")
}

async function getActivePlatformRoles(authClient, userId) {
  const { data, error } = await authClient
    .from("platform_memberships")
    .select("role, suspended_at")
    .eq("user_id", userId)
  if (error) {
    if (relationMissing(error)) return []
    throw error
  }
  return (data ?? [])
    .filter((r) => !r.suspended_at)
    .map((r) => String(r.role))
    .filter((r) => r === "platform_owner" || r === "platform_admin")
}

async function getSiteRoles(authClient, siteId, userId) {
  const { data, error } = await authClient
    .from("site_memberships")
    .select("role")
    .eq("user_id", userId)
    .eq("site_id", siteId)
  if (error) {
    if (relationMissing(error)) return []
    throw error
  }
  return (data ?? []).map((r) => {
    const role = String(r.role)
    return role === "memorial_owner" ? "memorial_admin" : role
  })
}

export async function updateSitePrivacySettingsWithDeps(deps, input) {
  const { authClient, adminClientFactory, logActivity } = deps
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  if (!siteId) return { ok: false, error: privacyErrorMessage("invalid_site") }

  const accessMode = normalizeSiteAccessMode(input?.accessMode)
  if (!accessMode) return { ok: false, error: privacyErrorMessage("invalid_access_mode") }

  const rawBackupEmail =
    typeof input?.backupStewardEmail === "string" ? input.backupStewardEmail.trim().toLowerCase() : ""
  if (rawBackupEmail && !EMAIL_RE.test(rawBackupEmail)) {
    return { ok: false, error: privacyErrorMessage("invalid_backup_email") }
  }
  const backupStewardEmail = rawBackupEmail || null

  const contributionsClosed = input?.contributionsClosed === true
  const requestedSearchIndexing = input?.searchIndexingEnabled === true
  const effectiveSearchIndexing = accessMode === "public" ? requestedSearchIndexing : false

  const rawPasscode = typeof input?.newPasscode === "string" ? input.newPasscode.trim() : ""
  if (rawPasscode && (rawPasscode.length < PASSCODE_MIN_LENGTH || rawPasscode.length > PASSCODE_MAX_LENGTH)) {
    return { ok: false, error: privacyErrorMessage("invalid_passcode") }
  }

  const { data: userData } = await authClient.auth.getUser()
  const user = userData?.user ?? null
  if (!user) return { ok: false, error: privacyErrorMessage("not_authenticated") }

  const platformRoles = await getActivePlatformRoles(authClient, user.id)
  const isPlatformAdmin = platformRoles.length > 0
  const siteRoles = isPlatformAdmin ? [] : await getSiteRoles(authClient, siteId, user.id)
  const isMemorialAdmin = siteRoles.includes("memorial_admin")
  if (!isPlatformAdmin && !isMemorialAdmin) {
    return { ok: false, error: privacyErrorMessage("forbidden") }
  }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: privacyErrorMessage("service_unavailable") }
  }

  const { data: site, error: readErr } = await admin
    .from("sites")
    .select("id, slug, access_mode, access_passcode_hash, contributions_closed, backup_steward_email, dispute_hold_at")
    .eq("id", siteId)
    .maybeSingle()

  if (readErr) {
    return { ok: false, error: privacyErrorMessage("supabase_error", readErr.message) }
  }
  if (!site) {
    return { ok: false, error: privacyErrorMessage("site_not_found") }
  }

  if (site.dispute_hold_at && !isPlatformAdmin) {
    return { ok: false, error: privacyErrorMessage("dispute_hold") }
  }

  let nextPasscodeHash = site.access_passcode_hash ?? null
  let passcodeUpdated = false
  if (rawPasscode) {
    nextPasscodeHash = hashSitePasscode(rawPasscode)
    passcodeUpdated = true
  }

  if (accessMode === "passcode" && !nextPasscodeHash) {
    return { ok: false, error: privacyErrorMessage("passcode_required") }
  }

  const now = new Date().toISOString()
  const { error: siteUpdateErr } = await admin
    .from("sites")
    .update({
      access_mode: accessMode,
      access_passcode_hash: nextPasscodeHash,
      contributions_closed: contributionsClosed,
      backup_steward_email: backupStewardEmail,
      updated_at: now,
    })
    .eq("id", siteId)

  if (siteUpdateErr) {
    return { ok: false, error: privacyErrorMessage("supabase_error", siteUpdateErr.message) }
  }

  const { error: settingsErr } = await admin
    .from("site_settings")
    .upsert(
      [
        {
          site_id: siteId,
          key: "search_indexing_enabled",
          value: effectiveSearchIndexing ? "true" : "false",
        },
      ],
      { onConflict: "site_id,key" },
    )

  if (settingsErr) {
    return { ok: false, error: privacyErrorMessage("supabase_error", settingsErr.message) }
  }

  if (logActivity) {
    try {
      await logActivity({
        userId: user.id,
        action: "settings_change",
        targetType: "site",
        targetId: siteId,
        siteId,
        details: {
          setting: "privacy_and_access",
          accessMode,
          searchIndexingEnabled: effectiveSearchIndexing,
          contributionsClosed,
          hasBackupStewardEmail: Boolean(backupStewardEmail),
          passcodeUpdated,
        },
      })
    } catch (err) {
      console.error("[privacy] Failed to log settings_change:", err)
    }
  }

  return {
    ok: true,
    siteId,
    slug: site.slug,
    accessMode,
    hasPasscode: Boolean(nextPasscodeHash),
    searchIndexingEnabled: effectiveSearchIndexing,
    contributionsClosed,
    backupStewardEmail,
  }
}
