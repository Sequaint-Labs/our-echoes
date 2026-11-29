// Memorial-scoped site member lifecycle (add / change role / remove / rename /
// reset password / send magic link). Pure ESM core so node:test can exercise
// it without next/headers.
//
// Authorization rules (enforced server-side; UI affordances mirror these):
// - Caller must be Memorial Admin of the target site, OR a Platform
//   Owner/Admin (active, not suspended).
// - For add / role-change / remove: caller cannot modify their own membership
//   on this site, and cannot remove or demote the last remaining Memorial Admin.
// - For rename / reset-password / magic-link: self-targeting is allowed
//   (an admin can fix their own profile name or send themselves a magic link).
// - Memorial Admins can assign admin/contributor roles. Memorial Owner is no
//   longer a role — see ADR-0006 (collapse memorial_owner into memorial_admin).
// - Platform managers acting on a site behave like an admin here.
//
// `unique (site_id, user_id)` constraint means each user has exactly one
// role per site; we update in place rather than insert duplicates.

import { randomBytes } from "node:crypto"
import { findExistingUserIdByEmail as findUserByEmailShared } from "../../../lib/users/find-user-by-email.mjs"

const VALID_ROLES = new Set(["memorial_admin", "contributor"])

const ERROR_MESSAGES = {
  not_authenticated: "You must be signed in.",
  forbidden: "Only a Memorial Admin or a Platform Admin can manage memorial members.",
  invalid_target: "A target user id is required.",
  invalid_email: "A valid email is required.",
  invalid_role: "Role must be memorial_admin or contributor.",
  invalid_site: "A target site id is required.",
  invalid_name: "Name must be 200 characters or fewer.",
  self_target: "You cannot modify your own membership on this site.",
  not_a_member: "That user is not a member of this site.",
  already_member: "That user is already a member of this site with that role.",
  last_admin: "Cannot remove or demote the last remaining Memorial Admin.",
  service_unavailable: "Server is missing Supabase service role credentials.",
  supabase_error: "Failed to update memorial membership.",
  no_email: "Could not find an email for that user.",
  already_suspended: "That user is already suspended on this site.",
  already_active: "That user is not currently suspended on this site.",
  cannot_suspend_self: "You cannot suspend your own membership on this site.",
  primary_steward_protected:
    "The Primary Steward (who created this memorial) cannot be removed, demoted, or suspended by another Memorial Admin. Contact Trust & Safety if stewardship needs to be transferred.",
  dispute_hold:
    "This memorial is currently under a Platform Admin dispute hold. Membership changes are temporarily frozen while our team reviews.",
  password_reset_forbidden:
    "Only a Platform Admin can reset user passwords. Send a magic-link sign-in invite instead.",
  cross_site_member_rename:
    "Cannot edit display name for a member who belongs to multiple memorials. Only the member or a Platform Admin can change their global profile name.",
}

export function memberLifecycleErrorMessage(code, detail) {
  if (code === "supabase_error" && detail) {
    return `Failed to update memorial membership: ${detail}`
  }
  return ERROR_MESSAGES[code] ?? "Failed to update memorial membership."
}

// Shared 16-character temp password generator (URL-safe). Exported so the
// admin-members and platform-admin lifecycle paths can produce identical
// tokens, and so tests can assert the length.
export function generateTempPassword() {
  return randomBytes(12).toString("base64").replace(/[+/=]/g, "x").slice(0, 16)
}

function relationMissing(error, _name) {
  // Only treat true "this relation is missing from the schema cache" cases as
  // missing. Earlier we matched on message.includes(name) / "does not exist",
  // which would silently swallow real errors like NOT NULL constraint
  // violations whose messages mention the relation name (e.g.
  // `null value in column "email" of relation "profiles" violates ...`).
  // That hid the actual root cause of the "edit name doesn't stick" bug.
  if (!error || typeof error !== "object") return false
  const message = typeof error.message === "string" ? error.message : ""
  const code = typeof error.code === "string" ? error.code : ""
  return code === "PGRST205" || message.includes("schema cache")
}

function normalizeRole(value) {
  return VALID_ROLES.has(value) ? value : null
}

function normalizeEmail(value) {
  if (typeof value !== "string") return null
  const trimmed = value.trim().toLowerCase()
  if (!trimmed) return null
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null
  return trimmed
}

// Returns { ok: true, value } where value is the trimmed name (or null when
// blank/undefined) capped at 200 chars, or { ok: false } when too long.
function normalizeFullName(value) {
  if (value === undefined || value === null) return { ok: true, value: null }
  if (typeof value !== "string") return { ok: false }
  const trimmed = value.trim()
  if (trimmed.length === 0) return { ok: true, value: null }
  if (trimmed.length > 200) return { ok: false }
  return { ok: true, value: trimmed }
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

async function getCallerSiteRole(adminClient, siteId, userId) {
  const { data, error } = await adminClient
    .from("site_memberships")
    .select("role")
    .eq("site_id", siteId)
    .eq("user_id", userId)
    .maybeSingle()
  if (error) {
    if (relationMissing(error, "site_memberships")) return null
    throw error
  }
  return data?.role ? normalizeRole(String(data.role)) : null
}

async function countActiveAdmins(adminClient, siteId) {
  const { count, error } = await adminClient
    .from("site_memberships")
    .select("user_id", { count: "exact", head: true })
    .eq("site_id", siteId)
    .eq("role", "memorial_admin")
  if (error) {
    if (relationMissing(error, "site_memberships")) return 0
    throw error
  }
  return count ?? 0
}

async function authorizeCaller({ authClient, adminClient, siteId }) {
  const {
    data: { user },
  } = await authClient.auth.getUser()
  if (!user) return { ok: false, error: memberLifecycleErrorMessage("not_authenticated") }

  const platformRoles = await getCallerActivePlatformRoles(authClient, user.id)
  const isPlatformManager = platformRoles.length > 0

  let siteRole = null
  if (!isPlatformManager) {
    siteRole = await getCallerSiteRole(adminClient, siteId, user.id)
  }
  const isAdmin = isPlatformManager || siteRole === "memorial_admin"
  if (!isAdmin) {
    return { ok: false, error: memberLifecycleErrorMessage("forbidden") }
  }
  return { ok: true, callerId: user.id, isPlatformManager, siteRole }
}

async function assertTargetIsMember(adminClient, siteId, targetUserId) {
  const { data, error } = await adminClient
    .from("site_memberships")
    .select("user_id, role")
    .eq("site_id", siteId)
    .eq("user_id", targetUserId)
    .maybeSingle()
  if (error) {
    if (relationMissing(error, "site_memberships")) return null
    throw error
  }
  return data ?? null
}

async function getSiteStewardshipState(adminClient, siteId) {
  try {
    const { data, error } = await adminClient
      .from("sites")
      .select("id, created_by, dispute_hold_at")
      .eq("id", siteId)
      .maybeSingle()
    if (error) {
      if (relationMissing(error, "sites")) return null
      return null
    }
    return data ?? null
  } catch {
    return null
  }
}

function tryLog(deps, params) {
  if (!deps.logActivity) return Promise.resolve()
  return Promise.resolve()
    .then(() => deps.logActivity(params))
    .catch((err) => {
      console.error("[admin/members] Failed to log:", err)
    })
}

async function findExistingUserIdByEmail(adminClient, email) {
  const result = await findUserByEmailShared(adminClient, email)
  if (!result.ok) {
    return {
      ok: false,
      error: memberLifecycleErrorMessage("supabase_error", result.error),
    }
  }
  return result
}

export async function addOrUpdateSiteMemberWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const generator =
    typeof deps.generateTempPassword === "function" ? deps.generateTempPassword : generateTempPassword
  const siteId = typeof input.siteId === "string" ? input.siteId.trim() : ""
  if (!siteId) return { ok: false, error: memberLifecycleErrorMessage("invalid_site") }
  const role = normalizeRole(input.role)
  if (!role) return { ok: false, error: memberLifecycleErrorMessage("invalid_role") }

  const fullNameNorm = normalizeFullName(input.fullName)
  if (!fullNameNorm.ok) return { ok: false, error: memberLifecycleErrorMessage("invalid_name") }
  const fullName = fullNameNorm.value

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: memberLifecycleErrorMessage("service_unavailable") }
  }

  const auth = await authorizeCaller({ authClient, adminClient: admin, siteId })
  if (!auth.ok) return auth

  const siteState = !auth.isPlatformManager
    ? await getSiteStewardshipState(admin, siteId)
    : null
  if (!auth.isPlatformManager && siteState?.dispute_hold_at) {
    return { ok: false, error: memberLifecycleErrorMessage("dispute_hold") }
  }

  let targetUserId = typeof input.targetUserId === "string" ? input.targetUserId.trim() : ""
  let createdTempPassword = null
  let isNewUser = false

  if (!targetUserId) {
    const email = normalizeEmail(input.email)
    if (!email) return { ok: false, error: memberLifecycleErrorMessage("invalid_email") }

    const found = await findExistingUserIdByEmail(admin, email)
    if (!found.ok) return found

    if (found.userId) {
      targetUserId = found.userId
    } else {
      const tempPassword = generator()
      const created = await admin.auth.admin.createUser({
        email,
        password: tempPassword,
        email_confirm: true,
      })
      if (created.error || !created.data?.user) {
        return {
          ok: false,
          error: memberLifecycleErrorMessage(
            "supabase_error",
            created.error?.message ?? "user not returned",
          ),
        }
      }
      targetUserId = created.data.user.id
      createdTempPassword = tempPassword
      isNewUser = true

      const { error: profileErr } = await admin
        .from("profiles")
        .upsert({ id: targetUserId, email, full_name: fullName }, { onConflict: "id" })
      if (profileErr && !relationMissing(profileErr, "profiles")) {
        console.error("[admin/members] Failed to upsert profile:", profileErr)
      }
    }
  }

  if (auth.callerId === targetUserId) {
    return { ok: false, error: memberLifecycleErrorMessage("self_target") }
  }

  // For pre-existing users with a name provided: only fill in the name if the
  // current profile name is null/empty. Renames go through updateSiteMemberName.
  if (!isNewUser && fullName !== null) {
    const { data: existingProfile, error: profileFetchErr } = await admin
      .from("profiles")
      .select("full_name")
      .eq("id", targetUserId)
      .maybeSingle()
    if (profileFetchErr && !relationMissing(profileFetchErr, "profiles")) {
      console.error("[admin/members] Failed to read profile:", profileFetchErr)
    } else {
      const currentName =
        typeof existingProfile?.full_name === "string" ? existingProfile.full_name.trim() : ""
      if (!currentName) {
        const { error: profileWriteErr } = await admin
          .from("profiles")
          .upsert({ id: targetUserId, full_name: fullName }, { onConflict: "id" })
        if (profileWriteErr && !relationMissing(profileWriteErr, "profiles")) {
          console.error("[admin/members] Failed to set profile name:", profileWriteErr)
        }
      }
    }
  }

  const existing = await admin
    .from("site_memberships")
    .select("user_id, role")
    .eq("site_id", siteId)
    .eq("user_id", targetUserId)
    .maybeSingle()
  const existingRow = existing.data ?? null

  if (existingRow && existingRow.role === role) {
    return { ok: false, error: memberLifecycleErrorMessage("already_member") }
  }

  // Demoting Primary Steward by an invited co-admin is blocked.
  if (
    !auth.isPlatformManager
    && existingRow
    && existingRow.role === "memorial_admin"
    && role !== "memorial_admin"
    && siteState?.created_by
    && siteState.created_by === targetUserId
  ) {
    return { ok: false, error: memberLifecycleErrorMessage("primary_steward_protected") }
  }

  // Demoting last admin is blocked: every memorial must keep at least one
  // Memorial Admin so it doesn't get orphaned.
  if (existingRow && existingRow.role === "memorial_admin" && role !== "memorial_admin") {
    const adminCount = await countActiveAdmins(admin, siteId)
    if (adminCount <= 1) {
      return { ok: false, error: memberLifecycleErrorMessage("last_admin") }
    }
  }

  if (existingRow) {
    const { error: updateErr } = await admin
      .from("site_memberships")
      .update({ role, granted_by: auth.callerId })
      .eq("site_id", siteId)
      .eq("user_id", targetUserId)
    if (updateErr) {
      return { ok: false, error: memberLifecycleErrorMessage("supabase_error", updateErr.message) }
    }
  } else {
    const { error: insertErr } = await admin
      .from("site_memberships")
      .insert({ site_id: siteId, user_id: targetUserId, role, granted_by: auth.callerId })
    if (insertErr) {
      return { ok: false, error: memberLifecycleErrorMessage("supabase_error", insertErr.message) }
    }
  }

  await tryLog(deps, {
    userId: auth.callerId,
    action: existingRow ? "memorial_member_role_changed" : "memorial_member_added",
    targetType: "profile",
    targetId: targetUserId,
    siteId,
    details: {
      actorUserId: auth.callerId,
      targetUserId,
      siteId,
      previousRole: existingRow?.role ?? null,
      role,
    },
  })

  return {
    ok: true,
    targetUserId,
    role,
    createdNewAccount: isNewUser,
    // Never expose plaintext temporary passwords to Memorial Admins (cross-tenant ATO risk).
    createdTempPassword: auth.isPlatformManager ? createdTempPassword : null,
  }
}

export async function removeSiteMemberWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const siteId = typeof input.siteId === "string" ? input.siteId.trim() : ""
  const targetUserId = typeof input.targetUserId === "string" ? input.targetUserId.trim() : ""
  if (!siteId) return { ok: false, error: memberLifecycleErrorMessage("invalid_site") }
  if (!targetUserId) return { ok: false, error: memberLifecycleErrorMessage("invalid_target") }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: memberLifecycleErrorMessage("service_unavailable") }
  }

  const auth = await authorizeCaller({ authClient, adminClient: admin, siteId })
  if (!auth.ok) return auth

  if (auth.callerId === targetUserId) {
    return { ok: false, error: memberLifecycleErrorMessage("self_target") }
  }

  const siteState = !auth.isPlatformManager
    ? await getSiteStewardshipState(admin, siteId)
    : null
  if (!auth.isPlatformManager && siteState?.dispute_hold_at) {
    return { ok: false, error: memberLifecycleErrorMessage("dispute_hold") }
  }

  const target = await admin
    .from("site_memberships")
    .select("user_id, role")
    .eq("site_id", siteId)
    .eq("user_id", targetUserId)
    .maybeSingle()
  if (!target.data) return { ok: false, error: memberLifecycleErrorMessage("not_a_member") }

  if (!auth.isPlatformManager && siteState?.created_by && siteState.created_by === targetUserId) {
    return { ok: false, error: memberLifecycleErrorMessage("primary_steward_protected") }
  }

  if (target.data.role === "memorial_admin") {
    const adminCount = await countActiveAdmins(admin, siteId)
    if (adminCount <= 1) {
      return { ok: false, error: memberLifecycleErrorMessage("last_admin") }
    }
  }

  const { error } = await admin
    .from("site_memberships")
    .delete()
    .eq("site_id", siteId)
    .eq("user_id", targetUserId)
  if (error) {
    return { ok: false, error: memberLifecycleErrorMessage("supabase_error", error.message) }
  }

  await tryLog(deps, {
    userId: auth.callerId,
    action: "memorial_member_removed",
    targetType: "profile",
    targetId: targetUserId,
    siteId,
    details: {
      actorUserId: auth.callerId,
      targetUserId,
      siteId,
      role: target.data.role,
    },
  })

  return { ok: true, targetUserId }
}

export async function updateSiteMemberNameWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const siteId = typeof input.siteId === "string" ? input.siteId.trim() : ""
  const targetUserId = typeof input.targetUserId === "string" ? input.targetUserId.trim() : ""
  if (!siteId) return { ok: false, error: memberLifecycleErrorMessage("invalid_site") }
  if (!targetUserId) return { ok: false, error: memberLifecycleErrorMessage("invalid_target") }

  // Allow empty string to explicitly clear the name (stored as null).
  const fullNameNorm = normalizeFullName(input.fullName ?? "")
  if (!fullNameNorm.ok) return { ok: false, error: memberLifecycleErrorMessage("invalid_name") }
  const nextName = fullNameNorm.value

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: memberLifecycleErrorMessage("service_unavailable") }
  }

  const auth = await authorizeCaller({ authClient, adminClient: admin, siteId })
  if (!auth.ok) return auth

  const member = await assertTargetIsMember(admin, siteId, targetUserId)
  if (!member) return { ok: false, error: memberLifecycleErrorMessage("not_a_member") }

  // Prevent a Memorial Admin on one site from overwriting the global `profiles.full_name`
  // of a user who also belongs to any other memorial site.
  if (!auth.isPlatformManager) {
    const { data: allMemberships, error: membershipsErr } = await admin
      .from("site_memberships")
      .select("site_id")
      .eq("user_id", targetUserId)
    if (membershipsErr && !relationMissing(membershipsErr, "site_memberships")) {
      return { ok: false, error: memberLifecycleErrorMessage("supabase_error", membershipsErr.message) }
    }
    const belongsToOtherSite = (allMemberships ?? []).some(
      (row) => row?.site_id && String(row.site_id) !== siteId,
    )
    if (belongsToOtherSite) {
      return { ok: false, error: memberLifecycleErrorMessage("cross_site_member_rename") }
    }
  }

  const { data: existingProfile, error: profileFetchErr } = await admin
    .from("profiles")
    .select("full_name, email")
    .eq("id", targetUserId)
    .maybeSingle()
  if (profileFetchErr && !relationMissing(profileFetchErr, "profiles")) {
    return { ok: false, error: memberLifecycleErrorMessage("supabase_error", profileFetchErr.message) }
  }
  const previousName =
    typeof existingProfile?.full_name === "string" ? existingProfile.full_name : null
  const existingEmail =
    typeof existingProfile?.email === "string" ? existingProfile.email : null

  // Resolve an email for the upsert payload. profiles.email is NOT NULL, and
  // PostgREST upsert is `INSERT ... ON CONFLICT DO UPDATE`, so the INSERT
  // half is validated even when the conflict branch is taken. Without an
  // email the write fails with a not-null violation that previously got
  // swallowed by an over-eager relationMissing() check.
  let emailForPayload = existingEmail
  if (!emailForPayload && typeof admin.auth?.admin?.getUserById === "function") {
    const authRes = await admin.auth.admin.getUserById(targetUserId)
    if (!authRes.error && typeof authRes.data?.user?.email === "string") {
      emailForPayload = authRes.data.user.email
    }
  }

  const upsertPayload = { id: targetUserId, full_name: nextName }
  if (emailForPayload) {
    upsertPayload.email = emailForPayload
  }

  const { error: writeErr } = await admin
    .from("profiles")
    .upsert(upsertPayload, { onConflict: "id" })
  if (writeErr && !relationMissing(writeErr, "profiles")) {
    return { ok: false, error: memberLifecycleErrorMessage("supabase_error", writeErr.message) }
  }

  await tryLog(deps, {
    userId: auth.callerId,
    action: "memorial_member_name_updated",
    targetType: "profile",
    targetId: targetUserId,
    siteId,
    details: {
      actorUserId: auth.callerId,
      targetUserId,
      siteId,
      previousName,
      nextName,
    },
  })

  return { ok: true, targetUserId, fullName: nextName }
}

export async function resetSiteMemberPasswordWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const generator =
    typeof deps.generateTempPassword === "function" ? deps.generateTempPassword : generateTempPassword
  const siteId = typeof input.siteId === "string" ? input.siteId.trim() : ""
  const targetUserId = typeof input.targetUserId === "string" ? input.targetUserId.trim() : ""
  if (!siteId) return { ok: false, error: memberLifecycleErrorMessage("invalid_site") }
  if (!targetUserId) return { ok: false, error: memberLifecycleErrorMessage("invalid_target") }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: memberLifecycleErrorMessage("service_unavailable") }
  }

  const auth = await authorizeCaller({ authClient, adminClient: admin, siteId })
  if (!auth.ok) return auth

  // Password resets are restricted to Platform Owner / Platform Admin only so a
  // Memorial Admin cannot take over another user's cross-tenant account.
  if (!auth.isPlatformManager) {
    return { ok: false, error: memberLifecycleErrorMessage("password_reset_forbidden") }
  }

  const member = await assertTargetIsMember(admin, siteId, targetUserId)
  if (!member) return { ok: false, error: memberLifecycleErrorMessage("not_a_member") }

  const tempPassword = generator()
  const { error: updateErr } = await admin.auth.admin.updateUserById(targetUserId, {
    password: tempPassword,
  })
  if (updateErr) {
    return { ok: false, error: memberLifecycleErrorMessage("supabase_error", updateErr.message) }
  }

  await tryLog(deps, {
    userId: auth.callerId,
    action: "memorial_member_password_reset",
    targetType: "profile",
    targetId: targetUserId,
    siteId,
    details: {
      actorUserId: auth.callerId,
      targetUserId,
      siteId,
    },
  })

  return { ok: true, tempPassword }
}

async function resolveTargetEmail(adminClient, targetUserId) {
  const profileRes = await adminClient
    .from("profiles")
    .select("email")
    .eq("id", targetUserId)
    .maybeSingle()
  const fromProfile =
    !profileRes.error && typeof profileRes.data?.email === "string" ? profileRes.data.email : null
  if (fromProfile && fromProfile.trim()) return fromProfile.trim()

  // Fall back to the auth user record.
  if (typeof adminClient.auth?.admin?.getUserById === "function") {
    const authRes = await adminClient.auth.admin.getUserById(targetUserId)
    const fromAuth =
      !authRes.error && typeof authRes.data?.user?.email === "string" ? authRes.data.user.email : null
    if (fromAuth && fromAuth.trim()) return fromAuth.trim()
  }
  return null
}

export async function sendSiteMemberMagicLinkWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const siteId = typeof input.siteId === "string" ? input.siteId.trim() : ""
  const targetUserId = typeof input.targetUserId === "string" ? input.targetUserId.trim() : ""
  if (!siteId) return { ok: false, error: memberLifecycleErrorMessage("invalid_site") }
  if (!targetUserId) return { ok: false, error: memberLifecycleErrorMessage("invalid_target") }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: memberLifecycleErrorMessage("service_unavailable") }
  }

  const auth = await authorizeCaller({ authClient, adminClient: admin, siteId })
  if (!auth.ok) return auth

  const member = await assertTargetIsMember(admin, siteId, targetUserId)
  if (!member) return { ok: false, error: memberLifecycleErrorMessage("not_a_member") }

  const email = await resolveTargetEmail(admin, targetUserId)
  if (!email) return { ok: false, error: memberLifecycleErrorMessage("no_email") }

  // Supabase Auth dispatches the magic-link email itself when SMTP is
  // configured (or via its built-in dev mailer). We deliberately do NOT
  // also send via Resend to avoid duplicate emails. See the magic-link
  // template in supabase/email-templates/magic-link.html.
  //
  // Pass `redirectTo` so the link bounces the user back to the originating
  // memorial's /auth/callback rather than Supabase's Site URL fallback
  // (which would land them on the canonical apex).
  const redirectTo = typeof input?.redirectTo === "string" && input.redirectTo
    ? input.redirectTo
    : undefined
  const linkRes = await admin.auth.admin.generateLink(
    redirectTo
      ? { type: "magiclink", email, options: { redirectTo } }
      : { type: "magiclink", email },
  )
  if (linkRes.error) {
    return { ok: false, error: memberLifecycleErrorMessage("supabase_error", linkRes.error.message) }
  }

  await tryLog(deps, {
    userId: auth.callerId,
    action: "memorial_member_magic_link_sent",
    targetType: "profile",
    targetId: targetUserId,
    siteId,
    details: {
      actorUserId: auth.callerId,
      targetUserId,
      siteId,
    },
  })

  return { ok: true, email }
}

// Per-memorial family flag. Family is a flag, not a canonical role: a user's
// role still controls permissions; the family flag controls visibility of
// family-only content. Visitors (no membership row) cannot be marked family
// directly -- we auto-create a `contributor` membership first so the flag has
// somewhere to live. Unmarking on a Visitor is a no-op (nothing to unset).
export async function setSiteMemberFamilyWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const siteId = typeof input.siteId === "string" ? input.siteId.trim() : ""
  const targetUserId = typeof input.targetUserId === "string" ? input.targetUserId.trim() : ""
  const isFamily = input.isFamily === true
  if (!siteId) return { ok: false, error: memberLifecycleErrorMessage("invalid_site") }
  if (!targetUserId) return { ok: false, error: memberLifecycleErrorMessage("invalid_target") }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: memberLifecycleErrorMessage("service_unavailable") }
  }

  const auth = await authorizeCaller({ authClient, adminClient: admin, siteId })
  if (!auth.ok) return auth

  const existing = await assertTargetIsMember(admin, siteId, targetUserId)

  let createdMembership = false
  if (!existing) {
    if (!isFamily) {
      // Visitor + unmark: nothing to change. Treat as success no-op.
      return { ok: true, targetUserId, isFamily: false, role: null, createdMembership: false }
    }
    // Auto-create a contributor membership so the flag has a row to live on.
    const insertRes = await admin
      .from("site_memberships")
      .insert({
        site_id: siteId,
        user_id: targetUserId,
        role: "contributor",
        is_family: true,
        granted_by: auth.callerId,
      })
    if (insertRes.error) {
      return { ok: false, error: memberLifecycleErrorMessage("supabase_error", insertRes.error.message) }
    }
    createdMembership = true

    await tryLog(deps, {
      userId: auth.callerId,
      action: "memorial_member_added",
      targetType: "profile",
      targetId: targetUserId,
      siteId,
      details: {
        actorUserId: auth.callerId,
        targetUserId,
        siteId,
        role: "contributor",
        reason: "auto_promote_for_family_flag",
      },
    })
  } else {
    const updateRes = await admin
      .from("site_memberships")
      .update({ is_family: isFamily })
      .eq("site_id", siteId)
      .eq("user_id", targetUserId)
    if (updateRes.error) {
      return { ok: false, error: memberLifecycleErrorMessage("supabase_error", updateRes.error.message) }
    }
  }

  await tryLog(deps, {
    userId: auth.callerId,
    action: "memorial_member_family_set",
    targetType: "profile",
    targetId: targetUserId,
    siteId,
    details: {
      actorUserId: auth.callerId,
      targetUserId,
      siteId,
      isFamily,
      createdMembership,
    },
  })

  const role = createdMembership ? "contributor" : normalizeRole(String(existing?.role ?? "")) ?? null
  return { ok: true, targetUserId, isFamily, role, createdMembership }
}

// Per-memorial "unmoderated" flag. Independent of role and family: any user
// can be flagged unmoderated on a site so their submitted media / messages /
// comments auto-publish (status='approved') instead of going to the
// moderation queue. Mirrors the family-flag pattern: Visitors (no membership
// row) are auto-promoted to a contributor membership so the flag has
// somewhere to live; unmarking on a Visitor is a no-op.
export async function setSiteMemberUnmoderatedWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const siteId = typeof input.siteId === "string" ? input.siteId.trim() : ""
  const targetUserId = typeof input.targetUserId === "string" ? input.targetUserId.trim() : ""
  const isUnmoderated = input.isUnmoderated === true
  if (!siteId) return { ok: false, error: memberLifecycleErrorMessage("invalid_site") }
  if (!targetUserId) return { ok: false, error: memberLifecycleErrorMessage("invalid_target") }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: memberLifecycleErrorMessage("service_unavailable") }
  }

  const auth = await authorizeCaller({ authClient, adminClient: admin, siteId })
  if (!auth.ok) return auth

  const existing = await assertTargetIsMember(admin, siteId, targetUserId)

  let createdMembership = false
  if (!existing) {
    if (!isUnmoderated) {
      return {
        ok: true,
        targetUserId,
        isUnmoderated: false,
        role: null,
        createdMembership: false,
      }
    }
    const insertRes = await admin
      .from("site_memberships")
      .insert({
        site_id: siteId,
        user_id: targetUserId,
        role: "contributor",
        is_unmoderated: true,
        granted_by: auth.callerId,
      })
    if (insertRes.error) {
      return { ok: false, error: memberLifecycleErrorMessage("supabase_error", insertRes.error.message) }
    }
    createdMembership = true

    await tryLog(deps, {
      userId: auth.callerId,
      action: "memorial_member_added",
      targetType: "profile",
      targetId: targetUserId,
      siteId,
      details: {
        actorUserId: auth.callerId,
        targetUserId,
        siteId,
        role: "contributor",
        reason: "auto_promote_for_unmoderated_flag",
      },
    })
  } else {
    const updateRes = await admin
      .from("site_memberships")
      .update({ is_unmoderated: isUnmoderated })
      .eq("site_id", siteId)
      .eq("user_id", targetUserId)
    if (updateRes.error) {
      return { ok: false, error: memberLifecycleErrorMessage("supabase_error", updateRes.error.message) }
    }
  }

  await tryLog(deps, {
    userId: auth.callerId,
    action: "memorial_member_unmoderated_set",
    targetType: "profile",
    targetId: targetUserId,
    siteId,
    details: {
      actorUserId: auth.callerId,
      targetUserId,
      siteId,
      isUnmoderated,
      createdMembership,
    },
  })

  const role = createdMembership
    ? "contributor"
    : normalizeRole(String(existing?.role ?? "")) ?? null
  return { ok: true, targetUserId, isUnmoderated, role, createdMembership }
}

// Per-memorial suspend / reinstate. Suspending a member sets
// `suspended_at = now()` so RLS denies their inserts on this site
// (media/messages/comments). Visitors (no membership row) are auto-promoted
// to a `contributor` membership row first so the suspension has somewhere to
// live -- mirrors the family-flag promotion pattern. Reinstating clears the
// timestamp.
export async function suspendSiteMemberWithDeps(deps, input) {
  return setSiteMemberSuspensionInternal(deps, input, /*suspend*/ true)
}

export async function reinstateSiteMemberWithDeps(deps, input) {
  return setSiteMemberSuspensionInternal(deps, input, /*suspend*/ false)
}

async function setSiteMemberSuspensionInternal(deps, input, suspend) {
  const { authClient, adminClientFactory } = deps
  const siteId = typeof input.siteId === "string" ? input.siteId.trim() : ""
  const targetUserId = typeof input.targetUserId === "string" ? input.targetUserId.trim() : ""
  if (!siteId) return { ok: false, error: memberLifecycleErrorMessage("invalid_site") }
  if (!targetUserId) return { ok: false, error: memberLifecycleErrorMessage("invalid_target") }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: memberLifecycleErrorMessage("service_unavailable") }
  }

  const auth = await authorizeCaller({ authClient, adminClient: admin, siteId })
  if (!auth.ok) return auth

  if (auth.callerId === targetUserId) {
    return { ok: false, error: memberLifecycleErrorMessage("cannot_suspend_self") }
  }

  if (!auth.isPlatformManager) {
    const siteState = await getSiteStewardshipState(admin, siteId)
    if (siteState?.dispute_hold_at) {
      return { ok: false, error: memberLifecycleErrorMessage("dispute_hold") }
    }
    if (suspend && siteState?.created_by && siteState.created_by === targetUserId) {
      return { ok: false, error: memberLifecycleErrorMessage("primary_steward_protected") }
    }
  }

  const existing = await assertTargetIsMember(admin, siteId, targetUserId)

  let createdMembership = false
  let previousRole = existing ? normalizeRole(String(existing.role)) : null

  if (!suspend) {
    if (!existing) {
      // Visitor + reinstate: nothing to clear.
      return { ok: false, error: memberLifecycleErrorMessage("already_active") }
    }
    const { data: row, error: selErr } = await admin
      .from("site_memberships")
      .select("suspended_at, role")
      .eq("site_id", siteId)
      .eq("user_id", targetUserId)
      .maybeSingle()
    if (selErr) {
      return { ok: false, error: memberLifecycleErrorMessage("supabase_error", selErr.message) }
    }
    if (!row || !row.suspended_at) {
      return { ok: false, error: memberLifecycleErrorMessage("already_active") }
    }
    const { error: updateErr } = await admin
      .from("site_memberships")
      .update({ suspended_at: null })
      .eq("site_id", siteId)
      .eq("user_id", targetUserId)
    if (updateErr) {
      return { ok: false, error: memberLifecycleErrorMessage("supabase_error", updateErr.message) }
    }
    previousRole = normalizeRole(String(row.role)) ?? previousRole
  } else {
    // Suspending.
    if (!existing) {
      // Visitor: auto-create a contributor membership marked suspended so the
      // suspension is enforceable if they later author content.
      const { error: insertErr } = await admin
        .from("site_memberships")
        .insert({
          site_id: siteId,
          user_id: targetUserId,
          role: "contributor",
          suspended_at: new Date().toISOString(),
          granted_by: auth.callerId,
        })
      if (insertErr) {
        return { ok: false, error: memberLifecycleErrorMessage("supabase_error", insertErr.message) }
      }
      createdMembership = true
      previousRole = "contributor"
    } else {
      const { data: row, error: selErr } = await admin
        .from("site_memberships")
        .select("suspended_at, role")
        .eq("site_id", siteId)
        .eq("user_id", targetUserId)
        .maybeSingle()
      if (selErr) {
        return { ok: false, error: memberLifecycleErrorMessage("supabase_error", selErr.message) }
      }
      if (row && row.suspended_at) {
        return { ok: false, error: memberLifecycleErrorMessage("already_suspended") }
      }
      const { error: updateErr } = await admin
        .from("site_memberships")
        .update({ suspended_at: new Date().toISOString() })
        .eq("site_id", siteId)
        .eq("user_id", targetUserId)
      if (updateErr) {
        return { ok: false, error: memberLifecycleErrorMessage("supabase_error", updateErr.message) }
      }
      previousRole = normalizeRole(String(row?.role ?? "")) ?? previousRole
    }
  }

  await tryLog(deps, {
    userId: auth.callerId,
    action: suspend ? "memorial_member_suspended" : "memorial_member_reinstated",
    targetType: "profile",
    targetId: targetUserId,
    siteId,
    details: {
      actorUserId: auth.callerId,
      targetUserId,
      siteId,
      role: previousRole,
      autoCreatedMembership: createdMembership,
    },
  })

  return {
    ok: true,
    targetUserId,
    suspended: suspend,
    role: previousRole,
    autoCreatedMembership: createdMembership,
  }
}
