"use server"

import { createClient } from "@/lib/supabase/server"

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
