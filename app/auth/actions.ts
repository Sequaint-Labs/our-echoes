"use server"

import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { logActivity } from "@/lib/activity-log"
import { signUpNewVisitorInstantWithDeps } from "./signup-instant.mjs"

/**
 * Whether this email already has a memorial profile (returning visitor).
 * Used by the login page; actual sign-in runs in the browser so PKCE cookies
 * are set correctly for magic links.
 */
export async function checkEmailRegistered(
  email: string,
): Promise<{ ok: true; registered: boolean } | { ok: false; error: string }> {
  const trimmed = email.trim().toLowerCase()
  if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return { ok: false, error: "Please enter a valid email address." }
  }

  const supabase = await createClient()
  const { data: existingProfile } = await supabase
    .from("profiles")
    .select("id")
    .eq("email", trimmed)
    .maybeSingle()

  return { ok: true, registered: !!existingProfile }
}

export type SignUpNewVisitorInstantResult =
  | { ok: true; email: string; password: string }
  | { ok: false; error: string }

/**
 * Create a brand-new visitor account synchronously and return a one-shot random
 * password to the same-origin client so the browser can immediately sign in via
 * `signInWithPassword`. This avoids the magic-link round trip for new visitors.
 *
 * SECURITY:
 *   - The temp password is delivered over HTTPS to the user that just supplied
 *     the email (same-origin Server Action call).
 *   - The plaintext password is NEVER logged. Activity log details only include
 *     the email and a `stage` marker.
 *   - "Real" password setup happens later via the magic-link / reset-password
 *     flow.
 */
export async function signUpNewVisitorInstant(input: {
  email: string
  fullName: string
  firstName?: string
  lastName?: string
}): Promise<SignUpNewVisitorInstantResult> {
  const supabase = await createClient()
  const result = await signUpNewVisitorInstantWithDeps(
    {
      authClient: supabase,
      adminClientFactory: () => createAdminClient(),
      logActivity: (params: Parameters<typeof logActivity>[0]) => logActivity(params),
    },
    input,
  )
  return result as SignUpNewVisitorInstantResult
}
