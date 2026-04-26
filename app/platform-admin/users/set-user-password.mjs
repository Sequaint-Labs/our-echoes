// Pure-ish core for the platform-admin-only `setUserPassword` server action.
// Lives as plain ESM so node:test (without TS strip) and the Next.js server
// action wrapper can both import it without pulling in next/headers.
//
// Plaintext password is never logged or persisted in `details`.

export const MIN_PASSWORD_LENGTH = 8
// bcrypt has a hard 72 byte/character limit; Supabase auth rejects beyond that.
export const MAX_PASSWORD_LENGTH = 72

const ERROR_MESSAGES = {
  not_authenticated: "You must be signed in.",
  forbidden: "Only Platform Owner or Platform Admin can set user passwords.",
  invalid_target: "A target user id is required.",
  self_target: "Use /auth/update-password to change your own password.",
  weak_password: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
  password_too_long: `Password must be at most ${MAX_PASSWORD_LENGTH} characters.`,
  service_unavailable: "Server is missing Supabase service role credentials.",
  supabase_error: "Failed to update password.",
}

export function setUserPasswordErrorMessage(code, detail) {
  if (code === "supabase_error" && detail) {
    return `Failed to update password: ${detail}`
  }
  return ERROR_MESSAGES[code] ?? "Failed to update password."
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

function normalizePlatformRole(value) {
  return value === "platform_owner" || value === "platform_admin" ? value : null
}

/**
 * Lightweight platform-role check that mirrors
 * `lib/authz/memberships.ts#hasPlatformManagementRole` semantics, including
 * the legacy `profiles.is_admin` fallback for pre-phase3 databases. Inlined
 * here so this module stays plain ESM and is easy to test.
 */
async function callerHasPlatformRole(supabase, userId) {
  let { data, error } = await supabase
    .from("platform_memberships")
    .select("role, suspended_at")
    .eq("user_id", userId)

  if (error && relationMissing(error, "suspended_at")) {
    const retry = await supabase
      .from("platform_memberships")
      .select("role")
      .eq("user_id", userId)
    data = (retry.data ?? []).map((r) => ({ ...r, suspended_at: null }))
    error = retry.error
  }

  if (error) {
    if (!relationMissing(error, "platform_memberships")) throw error
    const { data: profile } = await supabase
      .from("profiles")
      .select("is_admin")
      .eq("id", userId)
      .maybeSingle()
    return Boolean(profile && profile.is_admin === true)
  }

  for (const row of data ?? []) {
    if (row && row.suspended_at) continue
    if (normalizePlatformRole(String(row.role)) !== null) return true
  }

  // Legacy fallback for users still relying on profile flags.
  const { data: profile } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", userId)
    .maybeSingle()
  return Boolean(profile && profile.is_admin === true)
}

/**
 * @typedef {{ ok: true } | { ok: false, error: string }} SetUserPasswordResult
 */

/**
 * Execute the password-set policy with injected dependencies.
 *
 * Authorization: caller must be Platform Owner or Platform Admin
 * (verified server-side; client-supplied roles are never trusted).
 * Caller cannot use this to change their own password.
 * Activity logging is best-effort; failure to log never fails the action.
 *
 * @returns {Promise<SetUserPasswordResult>}
 */
export async function setUserPasswordWithDeps(deps, targetUserId, newPassword) {
  const { authClient, adminClientFactory } = deps

  const {
    data: { user },
  } = await authClient.auth.getUser()

  if (!user) {
    return { ok: false, error: setUserPasswordErrorMessage("not_authenticated") }
  }

  const isPlatformManager = await callerHasPlatformRole(authClient, user.id)
  if (!isPlatformManager) {
    return { ok: false, error: setUserPasswordErrorMessage("forbidden") }
  }

  if (typeof targetUserId !== "string" || targetUserId.trim().length === 0) {
    return { ok: false, error: setUserPasswordErrorMessage("invalid_target") }
  }

  if (targetUserId === user.id) {
    return { ok: false, error: setUserPasswordErrorMessage("self_target") }
  }

  if (typeof newPassword !== "string" || newPassword.length < MIN_PASSWORD_LENGTH) {
    return { ok: false, error: setUserPasswordErrorMessage("weak_password") }
  }

  if (newPassword.length > MAX_PASSWORD_LENGTH) {
    return { ok: false, error: setUserPasswordErrorMessage("password_too_long") }
  }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: setUserPasswordErrorMessage("service_unavailable") }
  }

  const { error } = await admin.auth.admin.updateUserById(targetUserId, {
    password: newPassword,
  })

  if (error) {
    return {
      ok: false,
      error: setUserPasswordErrorMessage("supabase_error", error.message),
    }
  }

  if (deps.logActivity) {
    try {
      await deps.logActivity({
        userId: user.id,
        action: "platform_admin_password_set",
        targetType: "profile",
        targetId: targetUserId,
        details: {
          actorUserId: user.id,
          targetUserId,
        },
      })
    } catch (logError) {
      console.error("[admin/users] Failed to log password set:", logError)
    }
  }

  return { ok: true }
}
