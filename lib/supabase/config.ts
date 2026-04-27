export const SUPABASE_SESSION_LIFETIME_SECONDS = 60 * 60 * 24 * 365

export function hasSupabasePublicEnv() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL
    && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  )
}

export function getSupabaseCookieOptions(isSecure: boolean) {
  return {
    lifetime: SUPABASE_SESSION_LIFETIME_SECONDS,
    path: "/",
    sameSite: "lax" as const,
    secure: isSecure,
  }
}
