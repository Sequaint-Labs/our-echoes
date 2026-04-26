// Platform-side per-site membership management. Pure ESM core so node:test
// can exercise authorization, role transitions, and last-owner protection
// without next/headers or a live Supabase.
//
// Authorization rules:
// - Caller must be Platform Owner or Platform Admin (active, not suspended).
// - Memorial Owners manage their own admins via the existing memorial UI;
//   this surface is the platform-side override for any site.
//
// Constraint reminder: site_memberships UNIQUE constraint is (site_id,
// user_id) -- a user can hold AT MOST one role per site. Adding a user
// who already has a different role on the same site is treated as a role
// change (handled explicitly so we can audit it).

const VALID_MEMORIAL_ROLES = new Set(["memorial_owner", "memorial_admin", "contributor"])

const ERROR_MESSAGES = {
  not_authenticated: "You must be signed in.",
  forbidden: "Only Platform Owner or Platform Admin can manage memorial members.",
  invalid_site: "A target site id is required.",
  invalid_target: "A target user id is required.",
  invalid_email: "A valid email is required.",
  invalid_role: "Role must be memorial_owner, memorial_admin, or contributor.",
  site_not_found: "Site not found.",
  not_a_member: "That user is not a member of this site.",
  already_member: "That user is already a member with the same role.",
  last_owner: "Cannot remove or demote the last remaining Memorial Owner.",
  transfer_same_user: "Source and destination users are the same.",
  transfer_target_not_owner_eligible: "Destination user must already be a Memorial Owner of this site.",
  service_unavailable: "Server is missing Supabase service role credentials.",
  supabase_error: "Failed to update memorial membership.",
}

export function membershipErrorMessage(code, detail) {
  if (code === "supabase_error" && detail) {
    return `Failed to update memorial membership: ${detail}`
  }
  return ERROR_MESSAGES[code] ?? "Failed to update memorial membership."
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
  return VALID_MEMORIAL_ROLES.has(value) ? value : null
}

function normalizeEmail(value) {
  if (typeof value !== "string") return null
  const trimmed = value.trim().toLowerCase()
  if (!trimmed) return null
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
    .map((row) => String(row.role))
    .filter((role) => role === "platform_owner" || role === "platform_admin")
}

async function authorizePlatformCaller(authClient) {
  const {
    data: { user },
  } = await authClient.auth.getUser()
  if (!user) return { ok: false, error: membershipErrorMessage("not_authenticated") }
  const roles = await getCallerActivePlatformRoles(authClient, user.id)
  if (roles.length === 0) return { ok: false, error: membershipErrorMessage("forbidden") }
  return { ok: true, callerId: user.id, roles }
}

async function getSite(adminClient, siteId) {
  const { data, error } = await adminClient
    .from("sites")
    .select("id, slug, name")
    .eq("id", siteId)
    .maybeSingle()
  if (error && !relationMissing(error, "sites")) throw error
  return data ?? null
}

async function getSiteMembership(adminClient, siteId, userId) {
  const { data, error } = await adminClient
    .from("site_memberships")
    .select("id, role, user_id, site_id")
    .eq("site_id", siteId)
    .eq("user_id", userId)
    .maybeSingle()
  if (error && !relationMissing(error, "site_memberships")) throw error
  return data ?? null
}

async function countSiteOwners(adminClient, siteId) {
  const { count, error } = await adminClient
    .from("site_memberships")
    .select("user_id", { count: "exact", head: true })
    .eq("site_id", siteId)
    .eq("role", "memorial_owner")
  if (error) {
    if (relationMissing(error, "site_memberships")) return 0
    throw error
  }
  return count ?? 0
}

function tryLog(deps, params) {
  if (!deps.logActivity) return Promise.resolve()
  return Promise.resolve()
    .then(() => deps.logActivity(params))
    .catch((err) => {
      console.error("[site-membership-lifecycle] Failed to log:", err)
    })
}

/**
 * Add or update a member by email or by existing user id.
 * - If the email maps to no auth user, creates one with a temp password
 *   (returned once for out-of-band handoff), mirroring the platform-admin
 *   add flow.
 * - If the user is already a member with a different role, this acts as a
 *   role change (separate audit event: memorial_member_role_changed).
 * - If the user already has the requested role, returns
 *   `{ ok: true, alreadyMember: true }` without re-logging.
 */
export async function addSiteMemberWithDeps(deps, input) {
  const { authClient, adminClientFactory, generateTempPassword } = deps
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  if (!siteId) return { ok: false, error: membershipErrorMessage("invalid_site") }

  const role = normalizeRole(input?.role)
  if (!role) return { ok: false, error: membershipErrorMessage("invalid_role") }

  const auth = await authorizePlatformCaller(authClient)
  if (!auth.ok) return auth

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: membershipErrorMessage("service_unavailable") }
  }

  const site = await getSite(admin, siteId)
  if (!site) return { ok: false, error: membershipErrorMessage("site_not_found") }

  let targetUserId = typeof input?.targetUserId === "string" ? input.targetUserId.trim() : ""
  let createdTempPassword = null
  let resolvedEmail = null

  if (!targetUserId) {
    const email = normalizeEmail(input?.email)
    if (!email) return { ok: false, error: membershipErrorMessage("invalid_email") }
    resolvedEmail = email

    const existing = await admin.auth.admin.listUsers({ page: 1, perPage: 200 })
    if (existing.error) {
      return { ok: false, error: membershipErrorMessage("supabase_error", existing.error.message) }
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
          error: membershipErrorMessage("supabase_error", created.error?.message ?? "user not returned"),
        }
      }
      targetUserId = created.data.user.id
      createdTempPassword = tempPassword

      const { error: profileErr } = await admin
        .from("profiles")
        .upsert({ id: targetUserId, email }, { onConflict: "id" })
      if (profileErr && !relationMissing(profileErr, "profiles")) {
        console.error("[site-membership-lifecycle] Failed to upsert profile:", profileErr)
      }
    }
  }

  // Check existing membership (UNIQUE on (site_id, user_id) means at most 1).
  const existingMembership = await getSiteMembership(admin, siteId, targetUserId)
  if (existingMembership && existingMembership.role === role) {
    return { ok: true, alreadyMember: true, targetUserId, siteId, role }
  }

  if (existingMembership) {
    // Role change. Last-owner protection if demoting an owner.
    if (existingMembership.role === "memorial_owner" && role !== "memorial_owner") {
      const ownerCount = await countSiteOwners(admin, siteId)
      if (ownerCount <= 1) {
        return { ok: false, error: membershipErrorMessage("last_owner") }
      }
    }
    const { error: updateErr } = await admin
      .from("site_memberships")
      .update({ role, granted_by: auth.callerId })
      .eq("site_id", siteId)
      .eq("user_id", targetUserId)
    if (updateErr) {
      return { ok: false, error: membershipErrorMessage("supabase_error", updateErr.message) }
    }
    await tryLog(deps, {
      userId: auth.callerId,
      action: "memorial_member_role_changed",
      targetType: "profile",
      targetId: targetUserId,
      siteId,
      details: {
        actorUserId: auth.callerId,
        siteId,
        slug: site.slug,
        targetUserId,
        targetEmail: resolvedEmail,
        previousRole: existingMembership.role,
        newRole: role,
        initiatedBy: "platform",
      },
    })
    return { ok: true, targetUserId, siteId, role, previousRole: existingMembership.role, createdTempPassword }
  }

  const { error: insertErr } = await admin
    .from("site_memberships")
    .insert({
      site_id: siteId,
      user_id: targetUserId,
      role,
      granted_by: auth.callerId,
    })
  if (insertErr) {
    return { ok: false, error: membershipErrorMessage("supabase_error", insertErr.message) }
  }

  await tryLog(deps, {
    userId: auth.callerId,
    action: "memorial_member_added",
    targetType: "profile",
    targetId: targetUserId,
    siteId,
    details: {
      actorUserId: auth.callerId,
      siteId,
      slug: site.slug,
      targetUserId,
      targetEmail: resolvedEmail,
      role,
      initiatedBy: "platform",
    },
  })

  return { ok: true, targetUserId, siteId, role, createdTempPassword }
}

/**
 * Change role of an existing member. Mirrors the role-change branch in
 * addSiteMemberWithDeps but errors when the user is not currently a member.
 */
export async function changeSiteMemberRoleWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  if (!siteId) return { ok: false, error: membershipErrorMessage("invalid_site") }
  const targetUserId = typeof input?.targetUserId === "string" ? input.targetUserId.trim() : ""
  if (!targetUserId) return { ok: false, error: membershipErrorMessage("invalid_target") }
  const role = normalizeRole(input?.role)
  if (!role) return { ok: false, error: membershipErrorMessage("invalid_role") }

  const auth = await authorizePlatformCaller(authClient)
  if (!auth.ok) return auth

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: membershipErrorMessage("service_unavailable") }
  }

  const site = await getSite(admin, siteId)
  if (!site) return { ok: false, error: membershipErrorMessage("site_not_found") }

  const existing = await getSiteMembership(admin, siteId, targetUserId)
  if (!existing) return { ok: false, error: membershipErrorMessage("not_a_member") }
  if (existing.role === role) {
    return { ok: true, alreadyMember: true, targetUserId, siteId, role }
  }

  if (existing.role === "memorial_owner" && role !== "memorial_owner") {
    const ownerCount = await countSiteOwners(admin, siteId)
    if (ownerCount <= 1) {
      return { ok: false, error: membershipErrorMessage("last_owner") }
    }
  }

  const { error: updateErr } = await admin
    .from("site_memberships")
    .update({ role, granted_by: auth.callerId })
    .eq("site_id", siteId)
    .eq("user_id", targetUserId)
  if (updateErr) {
    return { ok: false, error: membershipErrorMessage("supabase_error", updateErr.message) }
  }

  await tryLog(deps, {
    userId: auth.callerId,
    action: "memorial_member_role_changed",
    targetType: "profile",
    targetId: targetUserId,
    siteId,
    details: {
      actorUserId: auth.callerId,
      siteId,
      slug: site.slug,
      targetUserId,
      previousRole: existing.role,
      newRole: role,
      initiatedBy: "platform",
    },
  })

  return { ok: true, targetUserId, siteId, role, previousRole: existing.role }
}

/**
 * Remove a member from a site. Last-owner protection: if the only remaining
 * Memorial Owner is being removed, return last_owner error.
 */
export async function removeSiteMemberWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  if (!siteId) return { ok: false, error: membershipErrorMessage("invalid_site") }
  const targetUserId = typeof input?.targetUserId === "string" ? input.targetUserId.trim() : ""
  if (!targetUserId) return { ok: false, error: membershipErrorMessage("invalid_target") }

  const auth = await authorizePlatformCaller(authClient)
  if (!auth.ok) return auth

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: membershipErrorMessage("service_unavailable") }
  }

  const site = await getSite(admin, siteId)
  if (!site) return { ok: false, error: membershipErrorMessage("site_not_found") }

  const existing = await getSiteMembership(admin, siteId, targetUserId)
  if (!existing) return { ok: false, error: membershipErrorMessage("not_a_member") }

  if (existing.role === "memorial_owner") {
    const ownerCount = await countSiteOwners(admin, siteId)
    if (ownerCount <= 1) {
      return { ok: false, error: membershipErrorMessage("last_owner") }
    }
  }

  const { error: deleteErr } = await admin
    .from("site_memberships")
    .delete()
    .eq("site_id", siteId)
    .eq("user_id", targetUserId)
  if (deleteErr) {
    return { ok: false, error: membershipErrorMessage("supabase_error", deleteErr.message) }
  }

  await tryLog(deps, {
    userId: auth.callerId,
    action: "memorial_member_removed",
    targetType: "profile",
    targetId: targetUserId,
    siteId,
    details: {
      actorUserId: auth.callerId,
      siteId,
      slug: site.slug,
      targetUserId,
      removedRole: existing.role,
      initiatedBy: "platform",
    },
  })

  return { ok: true, targetUserId, siteId, removedRole: existing.role }
}

/**
 * Transfer Memorial Ownership from `fromUserId` to `toUserId`.
 *
 * Both users must already be Memorial Owners of the site (the caller adds
 * the destination as Owner first if needed). Demoting `fromUserId` to
 * `memorial_admin` after the transfer keeps the previous owner around as
 * an admin -- the simplest behavior, easy to reverse. If the caller wants
 * to remove them entirely they can do so with a separate Remove action.
 *
 * Last-owner protection: rejected if there is only one owner total
 * (because then the transfer source is also the only owner and would be
 * demoted, leaving zero owners). The destination must already be an
 * Owner so that ownership is never zero mid-transfer.
 */
export async function transferSiteOwnershipWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  if (!siteId) return { ok: false, error: membershipErrorMessage("invalid_site") }
  const fromUserId = typeof input?.fromUserId === "string" ? input.fromUserId.trim() : ""
  const toUserId = typeof input?.toUserId === "string" ? input.toUserId.trim() : ""
  if (!fromUserId || !toUserId) {
    return { ok: false, error: membershipErrorMessage("invalid_target") }
  }
  if (fromUserId === toUserId) {
    return { ok: false, error: membershipErrorMessage("transfer_same_user") }
  }

  const auth = await authorizePlatformCaller(authClient)
  if (!auth.ok) return auth

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: membershipErrorMessage("service_unavailable") }
  }

  const site = await getSite(admin, siteId)
  if (!site) return { ok: false, error: membershipErrorMessage("site_not_found") }

  const [fromMembership, toMembership] = await Promise.all([
    getSiteMembership(admin, siteId, fromUserId),
    getSiteMembership(admin, siteId, toUserId),
  ])
  if (!fromMembership || fromMembership.role !== "memorial_owner") {
    return { ok: false, error: membershipErrorMessage("not_a_member") }
  }
  if (!toMembership || toMembership.role !== "memorial_owner") {
    return { ok: false, error: membershipErrorMessage("transfer_target_not_owner_eligible") }
  }

  const ownerCount = await countSiteOwners(admin, siteId)
  if (ownerCount <= 1) {
    // Both Owners cannot resolve to a single user (we already checked
    // fromUserId !== toUserId), but keep the safety check anyway.
    return { ok: false, error: membershipErrorMessage("last_owner") }
  }

  // Demote the previous owner to memorial_admin so they retain access
  // unless the caller explicitly removes them next.
  const { error: demoteErr } = await admin
    .from("site_memberships")
    .update({ role: "memorial_admin", granted_by: auth.callerId })
    .eq("site_id", siteId)
    .eq("user_id", fromUserId)
  if (demoteErr) {
    return { ok: false, error: membershipErrorMessage("supabase_error", demoteErr.message) }
  }

  await tryLog(deps, {
    userId: auth.callerId,
    action: "memorial_owner_transferred",
    targetType: "profile",
    targetId: toUserId,
    siteId,
    details: {
      actorUserId: auth.callerId,
      siteId,
      slug: site.slug,
      fromUserId,
      toUserId,
      previousFromRole: "memorial_owner",
      newFromRole: "memorial_admin",
      initiatedBy: "platform",
    },
  })

  return {
    ok: true,
    siteId,
    fromUserId,
    toUserId,
    previousFromRole: "memorial_owner",
    newFromRole: "memorial_admin",
  }
}
