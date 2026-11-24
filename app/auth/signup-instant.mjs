// Pure-ish core for the public `signUpNewVisitorInstant` server action.
// Lives as plain ESM so node:test (without TS strip) and the Next.js server
// action wrapper can both import it without pulling in next/headers.
//
// SECURITY:
//   - This helper returns a freshly generated random password to the same-origin
//     client that just supplied the email. The client must use it immediately to
//     `signInWithPassword`; it is never displayed or persisted client-side.
//   - The plaintext password MUST NEVER be logged or written to activity_logs.
//   - The "real" password setup happens later via the magic-link / reset-password
//     flow.

import { randomBytes } from "node:crypto"

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const SIGNUP_INSTANT_ERRORS = {
  invalid_email: "Please enter a valid email address.",
  empty_name: "Please enter your name so we know who you are.",
  already_registered: "An account with that email already exists. Please sign in.",
  service_unavailable: "Server is missing Supabase service role credentials.",
  lookup_failed: "Could not verify email availability. Please try again.",
}

/**
 * Default generator: 32 random bytes → base64url (43 chars), well above the
 * 8-char minimum and free of `+`, `/`, or `=`.
 */
export function generateInstantPassword() {
  return randomBytes(32).toString("base64url")
}

/**
 * @typedef {{
 *   ok: true,
 *   email: string,
 *   password: string,
 * } | { ok: false, error: string }} SignUpInstantResult
 */

/**
 * Execute the instant-signup policy with injected dependencies.
 *
 * Flow:
 *   1. Validate trimmed email + non-empty fullName.
 *   2. Re-verify via the public-readable `profiles` table that the email is not
 *      already registered (authoritative; we never trust the client's earlier
 *      check from `checkEmailRegistered`).
 *   3. Generate a cryptographically strong random password.
 *   4. Use the service-role admin client to create the user with
 *      `email_confirm: true` (the admin API can do this regardless of the
 *      project's "Confirm email" toggle) and `user_metadata.full_name`.
 *   5. Append a `user_signup` activity log entry server-side.
 *   6. Return the one-shot password to the client to use for an immediate
 *      `signInWithPassword`.
 *
 * @returns {Promise<SignUpInstantResult>}
 */
export async function signUpNewVisitorInstantWithDeps(deps, { email, fullName, firstName, lastName } = {}) {
  const {
    authClient,
    adminClientFactory,
    generatePassword = generateInstantPassword,
    logActivity,
  } = deps

  const trimmedEmail = typeof email === "string" ? email.trim().toLowerCase() : ""
  if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
    return { ok: false, error: SIGNUP_INSTANT_ERRORS.invalid_email }
  }

  const trimmedName = typeof fullName === "string" ? fullName.trim() : ""
  if (trimmedName.length < 1) {
    return { ok: false, error: SIGNUP_INSTANT_ERRORS.empty_name }
  }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: SIGNUP_INSTANT_ERRORS.service_unavailable }
  }

  // `profiles.email` is revoked from anon/authenticated roles to prevent enumeration,
  // so uniqueness lookup runs through the service-role client.
  const lookupClient = typeof admin.from === "function" ? admin : authClient
  const { data: existing, error: lookupError } = await lookupClient
    .from("profiles")
    .select("id")
    .eq("email", trimmedEmail)
    .maybeSingle()

  if (lookupError) {
    return { ok: false, error: SIGNUP_INSTANT_ERRORS.lookup_failed }
  }
  if (existing) {
    return { ok: false, error: SIGNUP_INSTANT_ERRORS.already_registered }
  }

  const password = generatePassword()

  const { data, error } = await admin.auth.admin.createUser({
    email: trimmedEmail,
    password,
    email_confirm: true,
    user_metadata: { full_name: trimmedName, first_name: firstName ?? null, last_name: lastName ?? null },
  })

  if (error) {
    return { ok: false, error: error.message || "Failed to create account." }
  }

  if (logActivity) {
    try {
      await logActivity({
        userId: data && data.user && data.user.id ? data.user.id : null,
        userName: trimmedName,
        action: "user_signup",
        targetType: "profile",
        targetId: data && data.user && data.user.id ? data.user.id : null,
        details: { email: trimmedEmail, stage: "signup_instant" },
      })
    } catch (logError) {
      console.error("[auth/signup] Failed to log user_signup activity:", logError)
    }
  }

  return { ok: true, email: trimmedEmail, password }
}
