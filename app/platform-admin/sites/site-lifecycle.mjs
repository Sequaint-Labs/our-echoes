// Platform-side site lifecycle: suspend / reinstate / soft-delete /
// hard-purge. Pure ESM core so node:test can exercise authorization,
// state transitions, and audit logging without Next.js or Supabase.
//
// Authorization rules (enforced server-side; UI affordances mirror these):
// - Caller must be Platform Owner or Platform Admin (active, not suspended).
// - Suspend/reinstate are platform-only actions (Memorial Owners cannot
//   suspend their own site; that is intentionally a platform-operator
//   moderation pathway).
// - Soft-delete from this surface is platform-driven and bypasses the
//   memorial-owner grace period (purge can be scheduled or invoked now).
// - Hard-purge requires the site to already be soft-deleted. It deletes
//   the sites row; ON DELETE CASCADE foreign keys remove every
//   site-scoped row in dependent tables. Storage objects are removed by
//   the caller using the service-role admin client.
//
// Activity log actions emitted: site_suspended, site_reinstated,
// site_soft_deleted, site_reinstated_from_delete, site_hard_purged.

import { SITE_DELETION_GRACE_MS, SITE_STORAGE_BUCKETS } from "../../../lib/site-lifecycle/cascade.mjs"

const ERROR_MESSAGES = {
  not_authenticated: "You must be signed in.",
  forbidden: "Only Platform Owner or Platform Admin can manage site lifecycle.",
  invalid_target: "A target site id is required.",
  invalid_slug_confirm: "Slug confirmation does not match the site slug.",
  site_not_found: "Site not found.",
  already_suspended: "Site is already suspended.",
  not_suspended: "Site is not currently suspended.",
  already_deleted: "Site is already marked for deletion.",
  not_deleted: "Site is not in soft-deleted state.",
  dispute_hold_reason_required: "A reason is required to place a Dispute Hold.",
  already_on_dispute_hold: "Site is already under a Dispute Hold.",
  not_on_dispute_hold: "Site is not currently under a Dispute Hold.",
  service_unavailable: "Server is missing Supabase service role credentials.",
  supabase_error: "Failed to update site lifecycle.",
}

export function lifecycleErrorMessage(code, detail) {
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

async function getCallerActivePlatformRoles(supabase, userId) {
  const { data, error } = await supabase
    .from("platform_memberships")
    .select("role, suspended_at")
    .eq("user_id", userId)
  if (error) {
    if (!relationMissing(error, "platform_memberships") && !relationMissing(error, "suspended_at")) {
      throw error
    }
    return []
  }
  return (data ?? [])
    .filter((row) => !row.suspended_at)
    .map((row) => String(row.role))
    .filter((role) => role === "platform_owner" || role === "platform_admin")
}

async function authorizePlatformCaller(authClient) {
  const {
    data: { user },
  } = await authClient.auth.getUser()
  if (!user) return { ok: false, error: lifecycleErrorMessage("not_authenticated") }
  const roles = await getCallerActivePlatformRoles(authClient, user.id)
  if (roles.length === 0) {
    return { ok: false, error: lifecycleErrorMessage("forbidden") }
  }
  return { ok: true, callerId: user.id, roles }
}

async function getSite(adminClient, siteId) {
  const { data, error } = await adminClient
    .from("sites")
    .select(
      "id, slug, name, is_active, suspended_at, suspension_reason, suspended_by, deleted_at, scheduled_purge_at, deletion_requested_by, dispute_hold_at, dispute_hold_reason",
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
      console.error("[site-lifecycle] Failed to log:", err)
    })
}

function normalizeReason(value) {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed) return null
  return trimmed.slice(0, 500)
}

function parseStorageObjectPath(publicUrl, bucket) {
  if (typeof publicUrl !== "string" || !publicUrl) return null
  const marker = `/${bucket}/`
  const idx = publicUrl.indexOf(marker)
  if (idx === -1) return null
  const tail = publicUrl.slice(idx + marker.length)
  // Strip query string if any.
  const q = tail.indexOf("?")
  return q === -1 ? tail : tail.slice(0, q)
}

export async function suspendSiteWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  if (!siteId) return { ok: false, error: lifecycleErrorMessage("invalid_target") }

  const auth = await authorizePlatformCaller(authClient)
  if (!auth.ok) return auth

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: lifecycleErrorMessage("service_unavailable") }
  }

  const site = await getSite(admin, siteId)
  if (!site) return { ok: false, error: lifecycleErrorMessage("site_not_found") }
  if (site.suspended_at) {
    return { ok: true, alreadySuspended: true, siteId }
  }

  const reason = normalizeReason(input?.reason)
  const now = new Date().toISOString()
  const { error } = await admin
    .from("sites")
    .update({
      suspended_at: now,
      suspension_reason: reason,
      suspended_by: auth.callerId,
      updated_at: now,
    })
    .eq("id", siteId)
  if (error) return { ok: false, error: lifecycleErrorMessage("supabase_error", error.message) }

  await tryLog(deps, {
    userId: auth.callerId,
    action: "site_suspended",
    targetType: "site",
    targetId: siteId,
    siteId,
    details: { actorUserId: auth.callerId, slug: site.slug, reason },
  })

  return { ok: true, siteId }
}

export async function reinstateSiteWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  if (!siteId) return { ok: false, error: lifecycleErrorMessage("invalid_target") }

  const auth = await authorizePlatformCaller(authClient)
  if (!auth.ok) return auth

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: lifecycleErrorMessage("service_unavailable") }
  }

  const site = await getSite(admin, siteId)
  if (!site) return { ok: false, error: lifecycleErrorMessage("site_not_found") }
  if (!site.suspended_at) {
    return { ok: true, alreadyActive: true, siteId }
  }

  const now = new Date().toISOString()
  const { error } = await admin
    .from("sites")
    .update({
      suspended_at: null,
      suspension_reason: null,
      suspended_by: null,
      updated_at: now,
    })
    .eq("id", siteId)
  if (error) return { ok: false, error: lifecycleErrorMessage("supabase_error", error.message) }

  await tryLog(deps, {
    userId: auth.callerId,
    action: "site_reinstated",
    targetType: "site",
    targetId: siteId,
    siteId,
    details: { actorUserId: auth.callerId, slug: site.slug },
  })

  return { ok: true, siteId }
}

/**
 * Soft-delete a site.
 *
 * From the platform surface this can be invoked with `gracePeriodMs = 0` to
 * mark the site for purge with no countdown, or with the default 7-day grace
 * period (matching memorial-owner-initiated deletes).
 *
 * `slugConfirmation` MUST match the site slug exactly.
 */
export async function softDeleteSiteWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  if (!siteId) return { ok: false, error: lifecycleErrorMessage("invalid_target") }

  const auth = await authorizePlatformCaller(authClient)
  if (!auth.ok) return auth

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: lifecycleErrorMessage("service_unavailable") }
  }

  const site = await getSite(admin, siteId)
  if (!site) return { ok: false, error: lifecycleErrorMessage("site_not_found") }

  const slugConfirmation = typeof input?.slugConfirmation === "string" ? input.slugConfirmation.trim() : ""
  if (slugConfirmation !== site.slug) {
    return { ok: false, error: lifecycleErrorMessage("invalid_slug_confirm") }
  }

  if (site.deleted_at) {
    return { ok: true, alreadyDeleted: true, siteId, scheduledPurgeAt: site.scheduled_purge_at }
  }

  const graceMs = Number.isFinite(input?.gracePeriodMs)
    ? Math.max(0, Number(input.gracePeriodMs))
    : SITE_DELETION_GRACE_MS
  const now = new Date()
  const scheduled = graceMs > 0 ? new Date(now.getTime() + graceMs) : now

  const { error } = await admin
    .from("sites")
    .update({
      deleted_at: now.toISOString(),
      scheduled_purge_at: scheduled.toISOString(),
      deletion_requested_by: auth.callerId,
      updated_at: now.toISOString(),
    })
    .eq("id", siteId)
  if (error) return { ok: false, error: lifecycleErrorMessage("supabase_error", error.message) }

  await tryLog(deps, {
    userId: auth.callerId,
    action: "site_soft_deleted",
    targetType: "site",
    targetId: siteId,
    siteId,
    details: {
      actorUserId: auth.callerId,
      slug: site.slug,
      scheduledPurgeAt: scheduled.toISOString(),
      gracePeriodMs: graceMs,
      initiatedBy: "platform",
    },
  })

  return { ok: true, siteId, scheduledPurgeAt: scheduled.toISOString() }
}

/**
 * Cancel an in-flight soft-delete (i.e. clear deleted_at + scheduled_purge_at).
 * Only allowed while the row is soft-deleted but not yet purged. Used by
 * platform admins to undo a mistake; memorial-owner cancel uses the
 * danger-zone path with role checks.
 */
export async function cancelSoftDeleteSiteWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  if (!siteId) return { ok: false, error: lifecycleErrorMessage("invalid_target") }

  const auth = await authorizePlatformCaller(authClient)
  if (!auth.ok) return auth

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: lifecycleErrorMessage("service_unavailable") }
  }

  const site = await getSite(admin, siteId)
  if (!site) return { ok: false, error: lifecycleErrorMessage("site_not_found") }
  if (!site.deleted_at) {
    return { ok: false, error: lifecycleErrorMessage("not_deleted") }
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
  if (error) return { ok: false, error: lifecycleErrorMessage("supabase_error", error.message) }

  await tryLog(deps, {
    userId: auth.callerId,
    action: "site_reinstated_from_delete",
    targetType: "site",
    targetId: siteId,
    siteId,
    details: { actorUserId: auth.callerId, slug: site.slug },
  })

  return { ok: true, siteId }
}

/**
 * Hard-purge a soft-deleted site. Removes storage objects, then deletes
 * the sites row (which cascades to every site-scoped table via ON
 * DELETE CASCADE foreign keys). Logs site_hard_purged before the row
 * disappears so the audit entry survives the cascade (activity_logs is
 * scoped to the site and would also be deleted otherwise).
 */
export async function hardPurgeSiteWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  if (!siteId) return { ok: false, error: lifecycleErrorMessage("invalid_target") }

  const auth = await authorizePlatformCaller(authClient)
  if (!auth.ok) return auth

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: lifecycleErrorMessage("service_unavailable") }
  }

  const site = await getSite(admin, siteId)
  if (!site) return { ok: false, error: lifecycleErrorMessage("site_not_found") }
  if (!site.deleted_at) {
    return { ok: false, error: lifecycleErrorMessage("not_deleted") }
  }

  const slugConfirmation = typeof input?.slugConfirmation === "string" ? input.slugConfirmation.trim() : ""
  if (slugConfirmation !== site.slug) {
    return { ok: false, error: lifecycleErrorMessage("invalid_slug_confirm") }
  }

  // 1. Collect storage paths from media rows grouped by bucket.
  const pathsByBucket = new Map(SITE_STORAGE_BUCKETS.map((b) => [b, []]))
  let totalStorageObjects = 0
  try {
    const { data: mediaRows, error: mediaErr } = await admin
      .from("media")
      .select("file_url, thumbnail_url")
      .eq("site_id", siteId)
    if (mediaErr) throw mediaErr
    for (const row of mediaRows ?? []) {
      for (const candidateUrl of [row.file_url, row.thumbnail_url]) {
        for (const bucketName of SITE_STORAGE_BUCKETS) {
          const parsed = parseStorageObjectPath(candidateUrl, bucketName)
          if (parsed) {
            pathsByBucket.get(bucketName).push(parsed)
            totalStorageObjects += 1
            break
          }
        }
      }
    }
  } catch (err) {
    if (!relationMissing(err, "media")) {
      return { ok: false, error: lifecycleErrorMessage("supabase_error", err?.message ?? String(err)) }
    }
  }

  // 2. Log the purge BEFORE the cascade so the audit trail survives.
  await tryLog(deps, {
    userId: auth.callerId,
    action: "site_hard_purged",
    targetType: "site",
    targetId: siteId,
    // No siteId on purpose: activity_logs.site_id has FK CASCADE; if we
    // attached site_id this row would be deleted with the site.
    details: {
      actorUserId: auth.callerId,
      slug: site.slug,
      name: site.name,
      storageObjectsRemoved: totalStorageObjects,
      tablesPurged: "cascade",
    },
  })

  // 3. Remove storage objects in batches per bucket.
  let removedStorageCount = 0
  if (totalStorageObjects > 0 && admin.storage?.from) {
    const batchSize = 100
    for (const [bucketName, storagePaths] of pathsByBucket.entries()) {
      for (let i = 0; i < storagePaths.length; i += batchSize) {
        const batch = storagePaths.slice(i, i + batchSize)
        try {
          const { data, error } = await admin.storage.from(bucketName).remove(batch)
          if (error) {
            console.error("[site-lifecycle] storage remove error:", error)
          } else {
            removedStorageCount += (data ?? []).length
          }
        } catch (err) {
          console.error("[site-lifecycle] storage remove threw:", err)
        }
      }
    }
  }

  // 4. Delete the sites row; ON DELETE CASCADE removes everything else.
  const { error: deleteErr } = await admin.from("sites").delete().eq("id", siteId)
  if (deleteErr) {
    return { ok: false, error: lifecycleErrorMessage("supabase_error", deleteErr.message) }
  }

  return { ok: true, siteId, slug: site.slug, storageObjectsRemoved: removedStorageCount }
}

/**
 * Place a Dispute Hold ("Freeze Edits") on a memorial while next-of-kin
 * stewardship or abuse claims are verified. Keeps approved memories online
 * (does not unpublish or suspend) while blocking Memorial Admin destructive
 * edits, member removals/demotions, deletion, and privacy changes.
 */
export async function placeSiteDisputeHoldWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  if (!siteId) return { ok: false, error: lifecycleErrorMessage("invalid_target") }

  const auth = await authorizePlatformCaller(authClient)
  if (!auth.ok) return auth

  const reason = typeof input?.reason === "string" ? input.reason.trim().slice(0, 1000) : ""
  if (!reason) {
    return { ok: false, error: lifecycleErrorMessage("dispute_hold_reason_required") }
  }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: lifecycleErrorMessage("service_unavailable") }
  }

  const site = await getSite(admin, siteId)
  if (!site) return { ok: false, error: lifecycleErrorMessage("site_not_found") }
  if (site.deleted_at) {
    return { ok: false, error: lifecycleErrorMessage("already_deleted") }
  }

  const nowIso = new Date().toISOString()
  const { error } = await admin
    .from("sites")
    .update({
      dispute_hold_at: nowIso,
      dispute_hold_reason: reason,
      dispute_hold_by: auth.callerId,
      updated_at: nowIso,
    })
    .eq("id", siteId)
  if (error) return { ok: false, error: lifecycleErrorMessage("supabase_error", error.message) }

  await tryLog(deps, {
    userId: auth.callerId,
    action: "admin_action",
    targetType: "site",
    targetId: siteId,
    siteId,
    details: {
      event: "site_dispute_hold_placed",
      actorUserId: auth.callerId,
      slug: site.slug,
      reason,
    },
  })

  try {
    await admin.from("site_activity_log").insert({
      site_id: siteId,
      actor_id: auth.callerId,
      action_type: "dispute_hold_placed",
      metadata: { reason },
    })
  } catch {
    // Non-fatal if site_activity_log is absent in legacy mocks.
  }

  return { ok: true, siteId, disputeHoldAt: nowIso, reason }
}

export async function releaseSiteDisputeHoldWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  if (!siteId) return { ok: false, error: lifecycleErrorMessage("invalid_target") }

  const auth = await authorizePlatformCaller(authClient)
  if (!auth.ok) return auth

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: lifecycleErrorMessage("service_unavailable") }
  }

  const site = await getSite(admin, siteId)
  if (!site) return { ok: false, error: lifecycleErrorMessage("site_not_found") }

  const note =
    typeof input?.note === "string" && input.note.trim()
      ? input.note.trim().slice(0, 1000)
      : null
  const nowIso = new Date().toISOString()
  const { error } = await admin
    .from("sites")
    .update({
      dispute_hold_at: null,
      dispute_hold_reason: null,
      dispute_hold_by: null,
      updated_at: nowIso,
    })
    .eq("id", siteId)
  if (error) return { ok: false, error: lifecycleErrorMessage("supabase_error", error.message) }

  await tryLog(deps, {
    userId: auth.callerId,
    action: "admin_action",
    targetType: "site",
    targetId: siteId,
    siteId,
    details: {
      event: "site_dispute_hold_released",
      actorUserId: auth.callerId,
      slug: site.slug,
      note,
    },
  })

  try {
    await admin.from("site_activity_log").insert({
      site_id: siteId,
      actor_id: auth.callerId,
      action_type: "dispute_hold_released",
      metadata: { note },
    })
  } catch {
    // Non-fatal if site_activity_log is absent in legacy mocks.
  }

  return { ok: true, siteId }
}

// Test helpers -- exported to support unit tests.
export const __testing = { parseStorageObjectPath }
