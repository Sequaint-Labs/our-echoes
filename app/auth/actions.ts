"use server"

import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { logActivity } from "@/lib/activity-log"
import { getClientIpFromHeaders } from "@/lib/security/client-ip"
import { checkRateLimit } from "@/lib/security/rate-limit.mjs"
import { verifyTurnstileToken } from "@/lib/security/turnstile"
import { signUpNewVisitorInstantWithDeps } from "./signup-instant.mjs"

const EMAIL_LOOKUP_WINDOW_MS = 15 * 60 * 1000
const EMAIL_LOOKUP_LIMIT = 20

/**
 * Whether this email already has a memorial profile (returning visitor).
 * Uses service role because `profiles.email` SELECT is revoked from anon/authenticated
 * to prevent public email enumeration. Rate-limited per client IP.
 */
export async function checkEmailRegistered(
  email: string,
): Promise<{ ok: true; registered: boolean } | { ok: false; error: string }> {
  const trimmed = email.trim().toLowerCase()
  if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return { ok: false, error: "Please enter a valid email address." }
  }

  const clientIp = await getClientIpFromHeaders()
  if (clientIp) {
    const rate = checkRateLimit(`email_lookup:ip:${clientIp}`, {
      limit: EMAIL_LOOKUP_LIMIT,
      windowMs: EMAIL_LOOKUP_WINDOW_MS,
    })
    if (!rate.ok) {
      return {
        ok: false,
        error: "Too many sign-in attempts. Please wait a few minutes and try again.",
      }
    }
  }

  let admin
  try {
    admin = createAdminClient()
  } catch {
    return { ok: false, error: "Unable to verify email right now. Please try again." }
  }

  const { data: existingProfile, error } = await admin
    .from("profiles")
    .select("id")
    .eq("email", trimmed)
    .maybeSingle()

  if (error) {
    return { ok: false, error: "Unable to verify email right now. Please try again." }
  }

  return { ok: true, registered: !!existingProfile }
}

export type SignUpNewVisitorInstantResult =
  | { ok: true; email: string; password: string }
  | { ok: false; error: string }

/**
 * Create a brand-new visitor account synchronously and return a one-shot random
 * password to the same-origin client so the browser can immediately sign in via
 * `signInWithPassword`. Protected by rate limiting and Cloudflare Turnstile.
 */
export async function signUpNewVisitorInstant(input: {
  email: string
  fullName: string
  firstName?: string
  lastName?: string
  turnstileToken?: string | null
}): Promise<SignUpNewVisitorInstantResult> {
  const [supabase, clientIp] = await Promise.all([
    createClient(),
    getClientIpFromHeaders(),
  ])
  const result = await signUpNewVisitorInstantWithDeps(
    {
      authClient: supabase,
      adminClientFactory: () => createAdminClient(),
      logActivity: (params: Parameters<typeof logActivity>[0]) => logActivity(params),
      verifyTurnstile: verifyTurnstileToken,
      checkRateLimit,
    },
    { ...input, clientIp },
  )
  return result as SignUpNewVisitorInstantResult
}
