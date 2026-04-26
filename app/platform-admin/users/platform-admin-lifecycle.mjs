// Platform admin lifecycle policy (add / suspend / reinstate / remove).
// Pure ESM core so node:test can exercise it without next/headers.
//
// Authorization rules (enforced server-side; UI affordances mirror these):
// - Caller must be Platform Owner or Platform Admin (active, not suspended).
// - Caller cannot modify their own platform membership.
// - Cannot remove or suspend the last remaining active Platform Owner.
// - Only Platform Owners can manage other Platform Owners.
//   Platform Admins can manage other Platform Admins, but never Owners.

const VALID_ROLES = new Set(["platform_owner", "platform_admin"])

const ERROR_MESSAGES = {
  not_authenticated: "You must be signed in.",
  forbidden: "Only Platform Owner or Platform Admin can manage platform admins.",
  forbidden_owner: "Only a Platform Owner can manage another Platform Owner.",
  invalid_target: "A target user id is required.",
  invalid_email: "A valid email is required.",
  invalid_role: "Role must be platform_owner or platform_admin.",
  self_target: "You cannot modify your own platform membership.",
  not_a_platform_admin: "That user is not a platform admin.",
  already_member: "That user is already an active platform admin.",
  last_owner: "Cannot remove or suspend the last remaining Platform Owner.",
  service_unavailable: "Server is missing Supabase service role credentials.",
  supabase_error: "Failed to update platform membership.",
}

export function lifecycleErrorMessage(code, detail) {
  if (code === "supabase_error" && detail) {
    return `Failed to update platform membership: ${detail}`
  }
  return ERROR_MESSAGES[code] ?? "Failed to update platform membership."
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

function normalizeRole(value) {
  return VALID_ROLES.has(value) ? value : null
}

function normalizeEmail(value) {
  if (typeof value !== "string") return null
  const trimmed = value.trim().toLowerCase()
  if (!trimmed) return null
  // Cheap email shape; Supabase will reject anything truly malformed.
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null
  return trimmed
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
    .map((row) => normalizeRole(String(row.role)))
    .filter((role) => role !== null)
}

async function getTargetMembership(adminClient, targetUserId) {
  const { data, error } = await adminClient
    .from("platform_memberships")
    .select("user_id, role, suspended_at")
    .eq("user_id", targetUserId)
    .maybeSingle()
  if (error && !relationMissing(error, "platform_memberships") && !relationMissing(error, "suspended_at")) {
    throw error
  }
  return data ?? null
}

async function countActiveOwners(adminClient) {
  const { count, error } = await adminClient
    .from("platform_memberships")
    .select("user_id", { count: "exact", head: true })
    .eq("role", "platform_owner")
    .is("suspended_at", null)
  if (error) {
    if (relationMissing(error, "platform_memberships") || relationMissing(error, "suspended_at")) {
      return 0
    }
    throw error
  }
  return count ?? 0
}

async function authorizeCaller({ authClient, action, targetRole }) {
  const {
    data: { user },
  } = await authClient.auth.getUser()
  if (!user) return { ok: false, error: lifecycleErrorMessage("not_authenticated") }

  const roles = await getCallerActivePlatformRoles(authClient, user.id)
  const isOwner = roles.includes("platform_owner")
  const isAdmin = roles.includes("platform_admin") || isOwner
  if (!isAdmin) return { ok: false, error: lifecycleErrorMessage("forbidden") }

  // Only Platform Owners can manage Platform Owners.
  if (targetRole === "platform_owner" && !isOwner) {
    return { ok: false, error: lifecycleErrorMessage("forbidden_owner") }
  }

  return { ok: true, callerId: user.id, isOwner }
}

function tryLog(deps, params) {
  if (!deps.logActivity) return Promise.resolve()
  return Promise.resolve()
    .then(() => deps.logActivity(params))
    .catch((err) => {
      console.error("[platform-admin/lifecycle] Failed to log:", err)
    })
}

/**
 * Add (or upgrade) a platform admin.
 * - If `targetUserId` is provided, upserts a platform_memberships row for that user.
 * - Otherwise, looks up the auth user by email; creates them with a temp
 *   password if they don't exist. The temp password is returned so the caller
 *   can hand it off out-of-band; it is never logged.
 */
export async function addPlatformAdminWithDeps(deps, input) {
  const { authClient, adminClientFactory, generateTempPassword } = deps
  const role = normalizeRole(input.role ?? "platform_admin")
  if (!role) return { ok: false, error: lifecycleErrorMessage("invalid_role") }

  const auth = await authorizeCaller({ authClient, action: "add", targetRole: role })
  if (!auth.ok) return auth

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: lifecycleErrorMessage("service_unavailable") }
  }

  let targetUserId = typeof input.targetUserId === "string" ? input.targetUserId.trim() : ""
  let createdTempPassword = null

  if (!targetUserId) {
    const email = normalizeEmail(input.email)
    if (!email) return { ok: false, error: lifecycleErrorMessage("invalid_email") }

    if (auth.callerId === input.targetUserId) {
      return { ok: false, error: lifecycleErrorMessage("self_target") }
    }

    // Look up the user by email via the admin API.
    const existing = await admin.auth.admin.listUsers({ page: 1, perPage: 200 })
    if (existing.error) {
      return { ok: false, error: lifecycleErrorMessage("supabase_error", existing.error.message) }
    }
    const match = (existing.data?.users ?? []).find(
      (u) => (u.email ?? "").toLowerCase() === email,
    )
    if (match) {
      targetUserId = match.id
    } else {
      const tempPassword =
        typeof generateTempPassword === "function"
          ? generateTempPassword()
          : `Temp-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`
      const created = await admin.auth.admin.createUser({
        email,
        password: tempPassword,
        email_confirm: true,
      })
      if (created.error || !created.data?.user) {
        return {
          ok: false,
          error: lifecycleErrorMessage("supabase_error", created.error?.message ?? "user not returned"),
        }
      }
      targetUserId = created.data.user.id
      createdTempPassword = tempPassword

      // Best-effort profile row.
      const { error: profileErr } = await admin
        .from("profiles")
        .upsert({ id: targetUserId, email }, { onConflict: "id" })
      if (profileErr && !relationMissing(profileErr, "profiles")) {
        console.error("[platform-admin/lifecycle] Failed to upsert profile:", profileErr)
      }
    }
  }

  if (auth.callerId === targetUserId) {
    return { ok: false, error: lifecycleErrorMessage("self_target") }
  }

  const existingMembership = await getTargetMembership(admin, targetUserId)
  if (
    existingMembership
    && !existingMembership.suspended_at
    && existingMembership.role === role
  ) {
    return { ok: false, error: lifecycleErrorMessage("already_member") }
  }
  // Upgrading admin -> owner requires Owner authority (already enforced above).
  // The unique constraint is (user_id, role), not user_id alone, so we can't
  // upsert blindly: we check-then-update or insert. If the user already has
  // a row (possibly with a different role or suspended), update it in place
  // so each user holds at most one platform_memberships row.
  if (existingMembership) {
    const { error: updateErr } = await admin
      .from("platform_memberships")
      .update({ role, suspended_at: null, granted_by: auth.callerId })
      .eq("user_id", targetUserId)
    if (updateErr) {
      return { ok: false, error: lifecycleErrorMessage("supabase_error", updateErr.message) }
    }
  } else {
    const { error: insertErr } = await admin
      .from("platform_memberships")
      .insert({ user_id: targetUserId, role, suspended_at: null, granted_by: auth.callerId })
    if (insertErr) {
      return { ok: false, error: lifecycleErrorMessage("supabase_error", insertErr.message) }
    }
  }

  await tryLog(deps, {
    userId: auth.callerId,
    action: "platform_admin_added",
    targetType: "profile",
    targetId: targetUserId,
    details: { actorUserId: auth.callerId, targetUserId, role },
  })

  return { ok: true, targetUserId, createdTempPassword }
}

async function suspendOrRemove(deps, input, mode) {
  const { authClient, adminClientFactory } = deps
  const targetUserId = typeof input.targetUserId === "string" ? input.targetUserId.trim() : ""
  if (!targetUserId) return { ok: false, error: lifecycleErrorMessage("invalid_target") }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: lifecycleErrorMessage("service_unavailable") }
  }

  const target = await getTargetMembership(admin, targetUserId)
  if (!target) return { ok: false, error: lifecycleErrorMessage("not_a_platform_admin") }

  const auth = await authorizeCaller({ authClient, action: mode, targetRole: target.role })
  if (!auth.ok) return auth

  if (auth.callerId === targetUserId) {
    return { ok: false, error: lifecycleErrorMessage("self_target") }
  }

  if (target.role === "platform_owner") {
    // Last-active-owner guard: count BEFORE applying the change. If suspending
    // an already-suspended owner, that's a no-op (handled below); skip count.
    const ownerCount = await countActiveOwners(admin)
    const targetIsActiveOwner = !target.suspended_at
    if (targetIsActiveOwner && ownerCount <= 1) {
      return { ok: false, error: lifecycleErrorMessage("last_owner") }
    }
  }

  if (mode === "suspend") {
    if (target.suspended_at) {
      return { ok: true, alreadySuspended: true, targetUserId }
    }
    const { error } = await admin
      .from("platform_memberships")
      .update({ suspended_at: new Date().toISOString() })
      .eq("user_id", targetUserId)
    if (error) return { ok: false, error: lifecycleErrorMessage("supabase_error", error.message) }
    await tryLog(deps, {
      userId: auth.callerId,
      action: "platform_admin_suspended",
      targetType: "profile",
      targetId: targetUserId,
      details: { actorUserId: auth.callerId, targetUserId, role: target.role },
    })
    return { ok: true, targetUserId }
  }

  // mode === "remove"
  const { error } = await admin
    .from("platform_memberships")
    .delete()
    .eq("user_id", targetUserId)
  if (error) return { ok: false, error: lifecycleErrorMessage("supabase_error", error.message) }
  await tryLog(deps, {
    userId: auth.callerId,
    action: "platform_admin_removed",
    targetType: "profile",
    targetId: targetUserId,
    details: { actorUserId: auth.callerId, targetUserId, role: target.role },
  })
  return { ok: true, targetUserId }
}

export function suspendPlatformAdminWithDeps(deps, input) {
  return suspendOrRemove(deps, input, "suspend")
}

export function removePlatformAdminWithDeps(deps, input) {
  return suspendOrRemove(deps, input, "remove")
}

export async function reinstatePlatformAdminWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const targetUserId = typeof input.targetUserId === "string" ? input.targetUserId.trim() : ""
  if (!targetUserId) return { ok: false, error: lifecycleErrorMessage("invalid_target") }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: lifecycleErrorMessage("service_unavailable") }
  }

  const target = await getTargetMembership(admin, targetUserId)
  if (!target) return { ok: false, error: lifecycleErrorMessage("not_a_platform_admin") }

  const auth = await authorizeCaller({ authClient, action: "reinstate", targetRole: target.role })
  if (!auth.ok) return auth

  if (auth.callerId === targetUserId) {
    return { ok: false, error: lifecycleErrorMessage("self_target") }
  }

  if (!target.suspended_at) {
    return { ok: true, targetUserId, alreadyActive: true }
  }

  const { error } = await admin
    .from("platform_memberships")
    .update({ suspended_at: null })
    .eq("user_id", targetUserId)
  if (error) return { ok: false, error: lifecycleErrorMessage("supabase_error", error.message) }

  await tryLog(deps, {
    userId: auth.callerId,
    action: "platform_admin_reinstated",
    targetType: "profile",
    targetId: targetUserId,
    details: { actorUserId: auth.callerId, targetUserId, role: target.role },
  })
  return { ok: true, targetUserId }
}
