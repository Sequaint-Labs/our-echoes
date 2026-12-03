const CANONICAL_AUTH_ORIGIN = "https://www.ourechoes.org"

/**
 * Magic links and PKCE must return to the same origin as the browser tab that
 * requested sign-in when on platform hosts, or route via canonical auth handoff
 * when initiated from an external custom domain.
 */
export function getAuthSiteOrigin(): string {
  if (typeof window === "undefined") return ""
  return window.location.origin
}

/**
 * After /auth/callback, redirect on the same host the user used to open the
 * callback (localhost, production, preview, or custom domain).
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

export function isCustomDomainAuthOrigin(origin: string): boolean {
  if (!origin) return false
  try {
    const parsed = new URL(origin)
    const hostname = parsed.hostname.toLowerCase().replace(/\.$/, "")
    if (
      !hostname
      || hostname === "localhost"
      || hostname.endsWith(".localhost")
      || hostname === "127.0.0.1"
      || hostname === "::1"
      || hostname === "ourechoes.org"
      || hostname.endsWith(".ourechoes.org")
      || hostname === "ourechoes.com"
      || hostname.endsWith(".ourechoes.com")
      || hostname === "vercel.app"
      || hostname.endsWith(".vercel.app")
    ) {
      return false
    }
    return hostname.includes(".")
  } catch {
    return false
  }
}

const DEFAULT_POST_LOGIN_PATH = "/"

/**
 * Build redirect_to for Supabase email auth links.
 *
 * For third-party custom domains (which cannot be wildcarded in Supabase Auth
 * redirect allowlists), routes via `https://www.ourechoes.org/auth/callback`
 * with `handoff_host=<custom-domain>`, which verifies the OTP/code and
 * transfers the session over a signed 60s handoff token to `/auth/handoff`.
 */
export function getEmailAuthCallbackUrl(origin: string, nextPath: string): string {
  const trimmedOrigin = origin.endsWith("/") ? origin.slice(0, -1) : origin
  const safe =
    nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : DEFAULT_POST_LOGIN_PATH

  if (isCustomDomainAuthOrigin(trimmedOrigin)) {
    const customHostname = new URL(trimmedOrigin).hostname.toLowerCase().replace(/\.$/, "")
    const callbackUrl = new URL(`${CANONICAL_AUTH_ORIGIN}/auth/callback`)
    callbackUrl.searchParams.set("handoff_host", customHostname)
    if (safe !== DEFAULT_POST_LOGIN_PATH) {
      callbackUrl.searchParams.set("next", safe)
    }
    return callbackUrl.toString()
  }

  const base = trimmedOrigin + "/auth/callback"
  if (safe === DEFAULT_POST_LOGIN_PATH) {
    return base
  }
  return base + "?next=" + encodeURIComponent(safe)
}
