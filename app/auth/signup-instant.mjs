// Pure-ish core for the public `signUpNewVisitorInstant` server action.
// Lives as plain ESM so node:test (without TS strip) and the Next.js server
// action wrapper can both import it without pulling in next/headers.
//
// SECURITY:
//   - Protected by optional Cloudflare Turnstile verification + rate limiting.
//   - This helper returns a freshly generated random password to the same-origin
//     client that just supplied the email. The client must use it immediately to
//     `signInWithPassword`; it is never displayed or persisted client-side.
//   - The plaintext password MUST NEVER be logged or written to activity_logs.
//   - Instant-signup accounts are marked `app_metadata.email_verified_by_link = false`
//     until the user completes an email-link verification, gating memorial publish.

import { randomBytes } from "node:crypto"

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const SIGNUP_IP_WINDOW_MS = 15 * 60 * 1000
const SIGNUP_IP_LIMIT = 5
const SIGNUP_EMAIL_WINDOW_MS = 15 * 60 * 1000
const SIGNUP_EMAIL_LIMIT = 3

export const SIGNUP_INSTANT_ERRORS = {
  invalid_email: "Please enter a valid email address.",
  empty_name: "Please enter your name so we know who you are.",
  already_registered: "An account with that email already exists. Please sign in.",
  service_unavailable: "Server is missing Supabase service role credentials.",
  lookup_failed: "Could not verify email availability. Please try again.",
  rate_limited: "Too many sign-up attempts. Please wait a few minutes and try again.",
  turnstile_failed: "Please complete the human verification check.",
}

/**
 * Default generator: 32 random bytes → base64url (43 chars), well above the
 * 8-char minimum and free of `+`, `/`, or `=`.
 */
export function generateInstantPassword() {
  return randomBytes(32).toString("base64url")
}

/**
 * Execute the instant-signup policy with injected dependencies.
 */
export async function signUpNewVisitorInstantWithDeps(
  deps,
  { email, fullName, firstName, lastName, turnstileToken, clientIp } = {},
) {
  const {
    authClient,
    adminClientFactory,
    generatePassword = generateInstantPassword,
    logActivity,
    verifyTurnstile,
    checkRateLimit,
  } = deps

  const trimmedEmail = typeof email === "string" ? email.trim().toLowerCase() : ""
  if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
    return { ok: false, error: SIGNUP_INSTANT_ERRORS.invalid_email }
  }

  const trimmedName = typeof fullName === "string" ? fullName.trim() : ""
  if (trimmedName.length < 1) {
    return { ok: false, error: SIGNUP_INSTANT_ERRORS.empty_name }
  }

  if (typeof checkRateLimit === "function" && typeof clientIp === "string" && clientIp.trim()) {
    const ipLimit = await checkRateLimit(`signup_instant:ip:${clientIp.trim()}`, {
      limit: SIGNUP_IP_LIMIT,
      windowMs: SIGNUP_IP_WINDOW_MS,
    })
    if (ipLimit && ipLimit.ok === false) {
      return { ok: false, error: SIGNUP_INSTANT_ERRORS.rate_limited }
    }
  }

  if (typeof verifyTurnstile === "function") {
    const turnstileRes = await verifyTurnstile({
      token: turnstileToken ?? null,
      remoteIp: clientIp ?? null,
    })
    if (!turnstileRes?.ok) {
      return {
        ok: false,
        error: turnstileRes?.error || SIGNUP_INSTANT_ERRORS.turnstile_failed,
      }
    }
  }

  if (typeof checkRateLimit === "function") {
    const emailLimit = await checkRateLimit(`signup_instant:email:${trimmedEmail}`, {
      limit: SIGNUP_EMAIL_LIMIT,
      windowMs: SIGNUP_EMAIL_WINDOW_MS,
    })
    if (emailLimit && emailLimit.ok === false) {
      return { ok: false, error: SIGNUP_INSTANT_ERRORS.rate_limited }
    }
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
    user_metadata: {
      full_name: trimmedName,
      first_name: firstName ?? null,
      last_name: lastName ?? null,
    },
    app_metadata: {
      signup_method: "instant",
      email_verified_by_link: false,
    },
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
