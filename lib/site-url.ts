/**
 * Magic links and PKCE must return to the same origin as the browser tab that
 * requested sign-in. Never use NEXT_PUBLIC_SITE_URL here. It is often set to
 * production in .env.local while developing on http://localhost:3000.
 */
export function getAuthSiteOrigin(): string {
  if (typeof window === "undefined") return ""
  return window.location.origin
}

/**
 * After /auth/callback, redirect on the same host the user used to open the
 * callback (localhost, production, or preview). Rewriting to NEXT_PUBLIC_SITE_URL
 * can bounce localhost to production and break sessions.
 */
export function getSiteOriginFromRequest(requestUrl: URL): string {
  return requestUrl.origin
}

/**
 * The redirect query value may be encoded once or twice ("%2F" for "/").
 * Produces a safe relative path for the "next" callback param.
 */
export function normalizePostAuthPath(raw: string | null | undefined): string {
  if (raw == null || raw === "") return "/"
  let p = String(raw).trim()
  for (let i = 0; i < 2; i++) {
    try {
      const decoded = decodeURIComponent(p)
      if (decoded === p) break
      p = decoded
    } catch {
      break
    }
  }
  if (!p.startsWith("/") || p.startsWith("//")) return "/"
  return p
}

const DEFAULT_POST_LOGIN_PATH = "/"

/**
 * Build redirect_to for Supabase email auth links.
 *
 * Supabase matches redirect URLs literally. For example:
 * https://example.com/auth/callback does not match
 * https://example.com/auth/callback?next=%2F
 *
 * When post-login path is "/", omit the query string.
 * Add each origin you use in Supabase Auth URL settings, including localhost.
 */
export function getEmailAuthCallbackUrl(origin: string, nextPath: string): string {
  const trimmedOrigin = origin.endsWith("/") ? origin.slice(0, -1) : origin
  const base = trimmedOrigin + "/auth/callback"
  const safe =
    nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : DEFAULT_POST_LOGIN_PATH
  if (safe === DEFAULT_POST_LOGIN_PATH) {
    return base
  }
  return base + "?next=" + encodeURIComponent(safe)
}
