// Memorial-side site self-service: data export and owner-initiated soft
// delete with a 7-day grace period. Pure ESM for node:test coverage.
//
// Authorization rules (enforced server-side):
// - Caller must be authenticated.
// - Read paths (export) require Memorial Admin on the target site, OR
//   Platform Owner / Platform Admin.
// - Write paths (request deletion, cancel deletion) require Memorial
//   Admin on the target site, OR Platform Owner / Platform Admin.
// - Suspending is intentionally a platform-only action and is NOT
//   exposed to memorial admins.

import { SITE_DELETION_GRACE_MS, SITE_EXPORT_TABLES } from "../../../lib/site-lifecycle/cascade.mjs"

const ERROR_MESSAGES = {
  not_authenticated: "You must be signed in.",
  forbidden_export: "Only memorial admins (or platform admins) can export site data.",
  forbidden_delete: "Only a memorial admin (or platform admin) can delete this memorial.",
  invalid_target: "A target site id is required.",
  invalid_slug_confirm: "Slug confirmation does not match the site slug.",
  invalid_attestation: "All attestations must be confirmed.",
  site_not_found: "Site not found.",
  already_deleted: "Site is already pending deletion.",
  not_deleted: "Site is not currently scheduled for deletion.",
  service_unavailable: "Server is missing Supabase service role credentials.",
  supabase_error: "Failed to update site lifecycle.",
  too_large: "This memorial is larger than the export sanity-cap. Contact support to export.",
  dispute_hold:
    "This memorial is currently under a Platform Admin dispute hold. Deletion is temporarily frozen while our team reviews.",
}

export const SITE_EXPORT_MAX_BYTES = 5 * 1024 * 1024 * 1024 // 5 GiB sanity cap.

export function selfServiceErrorMessage(code, detail) {
  if (code === "supabase_error" && detail) {
    return `Failed to update site lifecycle: ${detail}`
  }
  return ERROR_MESSAGES[code] ?? "Failed to update site lifecycle."
}

function relationMissing(error, name) {
  if (!error || typeof error !== "object") return false
  const message = typeof error.message === "string" ? error.message : ""
  const code = typeof error.code === "string" ? error.code : ""
  return (
    code === "PGRST205"
    || message.includes(name)
    || message.includes("schema cache")
    || message.includes("does not exist")
  )
}

async function loadCallerRoles(supabase, userId, siteId) {
  const platformRes = await supabase
    .from("platform_memberships")
    .select("role, suspended_at")
    .eq("user_id", userId)

  let platformRoles = []
  if (platformRes.error) {
    if (!relationMissing(platformRes.error, "platform_memberships")) {
      throw platformRes.error
    }
  } else {
    platformRoles = (platformRes.data ?? [])
      .filter((row) => !row.suspended_at)
      .map((row) => String(row.role))
      .filter((role) => role === "platform_owner" || role === "platform_admin")
  }

  const siteRes = await supabase
    .from("site_memberships")
    .select("role")
    .eq("user_id", userId)
    .eq("site_id", siteId)
  let memorialRoles = []
  if (siteRes.error) {
    if (!relationMissing(siteRes.error, "site_memberships")) throw siteRes.error
  } else {
    memorialRoles = (siteRes.data ?? [])
      .map((row) => String(row.role))
      // Tolerate legacy `memorial_owner` literal during the migration window.
      .map((role) => (role === "memorial_owner" ? "memorial_admin" : role))
      .filter((role) =>
        role === "memorial_admin" || role === "contributor",
      )
  }

  return { platformRoles, memorialRoles }
}

async function getSite(adminClient, siteId) {
  const { data, error } = await adminClient
    .from("sites")
    .select(
      "id, slug, name, suspended_at, deleted_at, scheduled_purge_at, deletion_requested_by, dispute_hold_at",
    )
    .eq("id", siteId)
    .maybeSingle()
  if (error && !relationMissing(error, "sites")) throw error
  return data ?? null
}

function tryLog(deps, params) {
  if (!deps.logActivity) return Promise.resolve()
  return Promise.resolve()
    .then(() => deps.logActivity(params))
    .catch((err) => {
      console.error("[site-self-service] Failed to log:", err)
    })
}

/**
 * Build the manifest payload for a site data export. Pure data shape -- the
 * server action assembles the actual zip; this function exists so tests can
 * lock down the manifest format without spinning up Supabase.
 */
export function buildExportManifest({ site, generatedAt, caller, tableCounts, mediaCount, totalBytes }) {
  return {
    schemaVersion: 1,
    kind: "ourechoes-site-export",
    site: {
      id: site.id,
      slug: site.slug,
      name: site.name ?? null,
    },
    generatedAt: generatedAt instanceof Date ? generatedAt.toISOString() : String(generatedAt),
    generatedBy: {
      userId: caller.userId,
      role: caller.role,
    },
    tables: SITE_EXPORT_TABLES.map((name) => ({
      name,
      rowCount: tableCounts[name] ?? 0,
      file: `tables/${name}.ndjson`,
    })),
    media: {
      objectCount: mediaCount,
      directory: "media/",
    },
    totalBytes,
  }
}

/**
 * Authorize + collect the data needed to build an export. The actual zip
 * assembly + signed-url issuance lives in the server action so this module
 * stays free of Next.js / fs / JSZip dependencies and is unit-testable.
 */
export async function prepareSiteExportWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  if (!siteId) return { ok: false, error: selfServiceErrorMessage("invalid_target") }

  const {
    data: { user },
  } = await authClient.auth.getUser()
  if (!user) return { ok: false, error: selfServiceErrorMessage("not_authenticated") }

  const { platformRoles, memorialRoles } = await loadCallerRoles(authClient, user.id, siteId)
  const isPlatformAdmin = platformRoles.length > 0
  const isMemorialAdmin = memorialRoles.includes("memorial_admin")
  if (!isPlatformAdmin && !isMemorialAdmin) {
    return { ok: false, error: selfServiceErrorMessage("forbidden_export") }
  }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: selfServiceErrorMessage("service_unavailable") }
  }

  const site = await getSite(admin, siteId)
  if (!site) return { ok: false, error: selfServiceErrorMessage("site_not_found") }

  const role = isPlatformAdmin ? platformRoles[0] : "memorial_admin"

  await tryLog(deps, {
    userId: user.id,
    action: "site_data_exported",
    targetType: "site",
    targetId: siteId,
    siteId,
    details: { actorUserId: user.id, slug: site.slug, role },
  })

  return {
    ok: true,
    siteId,
    site,
    caller: { userId: user.id, role },
  }
}

/**
 * Memorial Owner-initiated soft delete. Adds a 7-day grace period (default)
 * during which the owner can call cancelSiteDeletion to undo. Memorial
 * admins (non-owners) cannot invoke this.
 */
export async function requestSiteDeletionWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  if (!siteId) return { ok: false, error: selfServiceErrorMessage("invalid_target") }

  const {
    data: { user },
  } = await authClient.auth.getUser()
  if (!user) return { ok: false, error: selfServiceErrorMessage("not_authenticated") }

  const { platformRoles, memorialRoles } = await loadCallerRoles(authClient, user.id, siteId)
  const isPlatformAdmin = platformRoles.length > 0
  const isAdmin = memorialRoles.includes("memorial_admin")
  if (!isPlatformAdmin && !isAdmin) {
    return { ok: false, error: selfServiceErrorMessage("forbidden_delete") }
  }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: selfServiceErrorMessage("service_unavailable") }
  }

  const site = await getSite(admin, siteId)
  if (!site) return { ok: false, error: selfServiceErrorMessage("site_not_found") }

  if (site.dispute_hold_at && !isPlatformAdmin) {
    return { ok: false, error: selfServiceErrorMessage("dispute_hold") }
  }

  const slugConfirmation = typeof input?.slugConfirmation === "string" ? input.slugConfirmation.trim() : ""
  if (slugConfirmation !== site.slug) {
    return { ok: false, error: selfServiceErrorMessage("invalid_slug_confirm") }
  }

  const attestations = input?.attestations ?? {}
  if (!attestations.iAmTheOwner || !attestations.understandPermanent || !attestations.exportedIfNeeded) {
    return { ok: false, error: selfServiceErrorMessage("invalid_attestation") }
  }

  if (site.deleted_at) {
    return { ok: true, alreadyDeleted: true, scheduledPurgeAt: site.scheduled_purge_at, siteId }
  }

  const graceMs = Number.isFinite(input?.gracePeriodMs)
    ? Math.max(0, Number(input.gracePeriodMs))
    : SITE_DELETION_GRACE_MS
  const now = new Date()
  const scheduled = new Date(now.getTime() + graceMs)

  const { error } = await admin
    .from("sites")
    .update({
      deleted_at: now.toISOString(),
      scheduled_purge_at: scheduled.toISOString(),
      deletion_requested_by: user.id,
      updated_at: now.toISOString(),
    })
    .eq("id", siteId)
  if (error) return { ok: false, error: selfServiceErrorMessage("supabase_error", error.message) }

  await tryLog(deps, {
    userId: user.id,
    action: "site_deletion_requested",
    targetType: "site",
    targetId: siteId,
    siteId,
    details: {
      actorUserId: user.id,
      slug: site.slug,
      scheduledPurgeAt: scheduled.toISOString(),
      gracePeriodMs: graceMs,
      initiatedBy: isPlatformAdmin ? "platform" : "memorial_admin",
    },
  })

  return { ok: true, siteId, scheduledPurgeAt: scheduled.toISOString() }
}

export async function cancelSiteDeletionWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  if (!siteId) return { ok: false, error: selfServiceErrorMessage("invalid_target") }

  const {
    data: { user },
  } = await authClient.auth.getUser()
  if (!user) return { ok: false, error: selfServiceErrorMessage("not_authenticated") }

  const { platformRoles, memorialRoles } = await loadCallerRoles(authClient, user.id, siteId)
  const isPlatformAdmin = platformRoles.length > 0
  const isAdmin = memorialRoles.includes("memorial_admin")
  if (!isPlatformAdmin && !isAdmin) {
    return { ok: false, error: selfServiceErrorMessage("forbidden_delete") }
  }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: selfServiceErrorMessage("service_unavailable") }
  }

  const site = await getSite(admin, siteId)
  if (!site) return { ok: false, error: selfServiceErrorMessage("site_not_found") }
  if (!site.deleted_at) {
    return { ok: false, error: selfServiceErrorMessage("not_deleted") }
  }

  const now = new Date().toISOString()
  const { error } = await admin
    .from("sites")
    .update({
      deleted_at: null,
      scheduled_purge_at: null,
      deletion_requested_by: null,
      updated_at: now,
    })
    .eq("id", siteId)
  if (error) return { ok: false, error: selfServiceErrorMessage("supabase_error", error.message) }

  await tryLog(deps, {
    userId: user.id,
    action: "site_deletion_canceled",
    targetType: "site",
    targetId: siteId,
    siteId,
    details: { actorUserId: user.id, slug: site.slug },
  })

  return { ok: true, siteId }
}
