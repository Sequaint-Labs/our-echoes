/**
 * Client helper that POSTs an auth-related activity event to
 * `/api/activity/log`. The endpoint is the only sanctioned writer of
 * `activity_logs` for browser callers; it derives `user_id` and email
 * server-side from the cookie session for `user_login` / `user_logout`,
 * so callers MUST invoke this BEFORE clearing the session (i.e. before
 * `supabase.auth.signOut()`).
 */
export async function logClientAuthEvent(
  action:
    | "user_signup"
    | "user_signup_failed"
    | "user_login_failed"
    | "user_login"
    | "user_logout",
  payload: {
    email?: string
    reason?: string
    stage?: string
    metadata?: Record<string, unknown>
  } = {},
): Promise<void> {
  try {
    await fetch("/api/activity/log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...payload }),
      // Fire-and-forget on unload paths; keepalive lets the browser
      // finish the request even if the page is being torn down by the
      // post-signout redirect.
      keepalive: true,
    })
  } catch (error) {
    console.error("[Auth] Failed to write activity log:", error)
  }
}
