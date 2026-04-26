/**
 * Canonical site-origin helpers.
 *
 * `www.ourechoes.org` is the canonical platform host. The bare apex
 * `ourechoes.org` 307-redirects to www at the edge, which silently breaks
 * integrations that don't follow redirects (Stripe webhooks, some OAuth
 * provider callbacks, hand-rolled `fetch()` with `redirect: 'manual'`).
 *
 * To prevent regressions, code that needs to construct an absolute URL to
 * the platform host MUST go through `getSiteOrigin()` / `getSiteHost()`
 * instead of hardcoding `https://ourechoes.org`. Tenant subdomains
 * (`<slug>.ourechoes.org`) are still constructed against the bare apex —
 * see `lib/tenancy/host-routing.ts` for that side of the routing model.
 *
 * Resolution order (server side):
 *   1. `NEXT_PUBLIC_SITE_ORIGIN` (explicit override, set in Vercel for prod)
 *   2. `NEXT_PUBLIC_SITE_URL` (legacy var still used in several call sites)
 *   3. `VERCEL_URL` (auto-set on Vercel preview deployments)
 *   4. `http://localhost:3000` for non-production fallback
 *   5. `https://www.ourechoes.org` as the final production default
 */

const PRODUCTION_SITE_ORIGIN = "https://www.ourechoes.org"
const LOCAL_DEV_ORIGIN = "http://localhost:3000"

function normalizeOrigin(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ""
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  return withProtocol.endsWith("/") ? withProtocol.slice(0, -1) : withProtocol
}

export function getSiteOrigin(): string {
  const explicit =
    process.env.NEXT_PUBLIC_SITE_ORIGIN || process.env.NEXT_PUBLIC_SITE_URL
  if (explicit) {
    const normalized = normalizeOrigin(explicit)
    if (normalized) return normalized
  }

  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`
  }

  if (process.env.NODE_ENV !== "production") {
    return LOCAL_DEV_ORIGIN
  }

  return PRODUCTION_SITE_ORIGIN
}

export function getSiteHost(): string {
  try {
    return new URL(getSiteOrigin()).host
  } catch {
    return "www.ourechoes.org"
  }
}

export const CANONICAL_PLATFORM_ORIGIN = PRODUCTION_SITE_ORIGIN
export const CANONICAL_PLATFORM_HOST = "www.ourechoes.org"
