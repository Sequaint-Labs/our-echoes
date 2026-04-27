// Platform-admin: edit a user's display name (profiles.full_name).
// Pure ESM core so node:test can exercise it without next/headers.
//
// Authorization rules:
// - Caller must be Platform Owner or Platform Admin (active, not suspended).
// - Target user id is required; the caller may target themselves.
// - Empty / whitespace-only names are rejected.
// - Names longer than 120 characters are rejected.
// - If no profiles row exists yet for the target, one is inserted.

const NAME_MAX_LENGTH = 120

const ERROR_MESSAGES = {
  not_authenticated: "You must be signed in.",
  forbidden: "Only Platform Owner or Platform Admin can edit user names.",
  invalid_target: "A target user id is required.",
  invalid_name: "Name is required.",
  name_too_long: `Name must be ${NAME_MAX_LENGTH} characters or fewer.`,
  not_a_user: "That user does not exist.",
  service_unavailable: "Server is missing Supabase service role credentials.",
  supabase_error: "Failed to update user name.",
}

export function updateUserNameErrorMessage(code, detail) {
  if (code === "supabase_error" && detail) {
    return `Failed to update user name: ${detail}`
  }
  return ERROR_MESSAGES[code] ?? "Failed to update user name."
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

function tryLog(deps, params) {
  if (!deps.logActivity) return Promise.resolve()
  return Promise.resolve()
    .then(() => deps.logActivity(params))
    .catch((err) => {
      console.error("[platform-admin/update-user-name] Failed to log:", err)
    })
}

export async function updatePlatformUserNameWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps

  const targetUserId = typeof input?.targetUserId === "string" ? input.targetUserId.trim() : ""
  if (!targetUserId) {
    return { ok: false, error: updateUserNameErrorMessage("invalid_target") }
  }

  if (typeof input?.fullName !== "string") {
    return { ok: false, error: updateUserNameErrorMessage("invalid_name") }
  }
  const trimmed = input.fullName.trim()
  if (trimmed.length === 0) {
    return { ok: false, error: updateUserNameErrorMessage("invalid_name") }
  }
  if (trimmed.length > NAME_MAX_LENGTH) {
    return { ok: false, error: updateUserNameErrorMessage("name_too_long") }
  }

  // Authn / Authz: caller must be an active platform manager.
  const {
    data: { user: caller },
  } = await authClient.auth.getUser()
  if (!caller) {
    return { ok: false, error: updateUserNameErrorMessage("not_authenticated") }
  }
  const callerRoles = await getCallerActivePlatformRoles(authClient, caller.id)
  if (callerRoles.length === 0) {
    return { ok: false, error: updateUserNameErrorMessage("forbidden") }
  }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: updateUserNameErrorMessage("service_unavailable") }
  }

  // Verify the target exists in auth (so we don't silently insert an orphan
  // profile). Look up via the admin API; profiles row may or may not exist.
  let targetEmail = null
  if (typeof admin.auth?.admin?.getUserById === "function") {
    const authRes = await admin.auth.admin.getUserById(targetUserId)
    if (authRes.error || !authRes.data?.user) {
      return { ok: false, error: updateUserNameErrorMessage("not_a_user") }
    }
    targetEmail = typeof authRes.data.user.email === "string" ? authRes.data.user.email : null
  }

  // Read current profile (if any) so we can record the old name and decide
  // between insert vs update. An empty profiles row is fine to insert.
  const { data: existingProfile, error: profileFetchErr } = await admin
    .from("profiles")
    .select("id, full_name, email")
    .eq("id", targetUserId)
    .maybeSingle()
  if (profileFetchErr && !relationMissing(profileFetchErr, "profiles")) {
    return {
      ok: false,
      error: updateUserNameErrorMessage("supabase_error", profileFetchErr.message),
    }
  }

  const previousName =
    typeof existingProfile?.full_name === "string" ? existingProfile.full_name : null

  // Idempotent no-op: nothing to do if the name is unchanged.
  if (previousName !== null && previousName === trimmed) {
    return { ok: true, targetUserId, fullName: trimmed, unchanged: true }
  }

  // Always include email in the upsert payload. profiles.email is NOT NULL,
  // and PostgREST translates upsert into `INSERT ... ON CONFLICT DO UPDATE`,
  // so PG validates NOT NULL on the proposed INSERT row even when the
  // conflict path will actually be taken. Pass the existing email (or fall
  // back to the auth user's email for a brand-new profile row) so the insert
  // half of the upsert satisfies the constraint.
  const existingEmail =
    typeof existingProfile?.email === "string" ? existingProfile.email : null
  const upsertPayload = { id: targetUserId, full_name: trimmed }
  const emailForPayload = existingEmail ?? targetEmail
  if (emailForPayload) {
    upsertPayload.email = emailForPayload
  }

  const { error: writeErr } = await admin
    .from("profiles")
    .upsert(upsertPayload, { onConflict: "id" })
  if (writeErr && !relationMissing(writeErr, "profiles")) {
    return { ok: false, error: updateUserNameErrorMessage("supabase_error", writeErr.message) }
  }

  await tryLog(deps, {
    userId: caller.id,
    action: "platform_user_name_updated",
    targetType: "profile",
    targetId: targetUserId,
    details: {
      actorUserId: caller.id,
      targetUserId,
      oldName: previousName,
      newName: trimmed,
    },
  })

  return { ok: true, targetUserId, fullName: trimmed }
}
