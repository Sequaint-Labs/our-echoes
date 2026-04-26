/**
 * Decide the `Domain` attribute to attach to Supabase auth cookies so a session
 * minted on one host (e.g. `alex.localhost` / `alex.ourechoes.org`) is also
 * sent to sibling hosts under the same platform apex.
 *
 * Returns `undefined` when no `Domain` should be set (the cookie remains
 * host-only). That covers Vercel preview deployments, unknown hosts, and any
 * host where cross-subdomain sharing is not appropriate.
 *
 * Decision table:
 *   localhost                            -> undefined (host-only; see note below)
 *   <slug>.localhost[:port]              -> undefined (host-only; see note below)
 *   ourechoes.org / www.ourechoes.org    -> ".ourechoes.org"
 *   <slug>.ourechoes.org                 -> ".ourechoes.org"
 *   anything else (preview/legacy/IP/…)  -> undefined (host-only)
 *
 * Note on localhost: Chromium refuses Set-Cookie writes whose `Domain`
 * attribute resolves to `localhost` because its registered-domain lookup
 * returns empty for the single-label TLD `localhost` — the cookie is silently
 * dropped. Firefox additionally partitions localhost cookies by port. There
 * is no portable way to share a session across `*.localhost` subdomains via
 * `Domain=`, so we deliberately fall back to host-only cookies in dev. Each
 * `*.localhost:3000` tenant therefore requires its own sign-in until the user
 * is on the canonical `.ourechoes.org` apex (where multi-label `Domain=` is
 * honored by every browser). See ADR-0016 follow-up note.
 *
 * Pure function. Safe to call from both server and browser code.
 */
export function getAuthCookieDomain(
  host: string | null | undefined,
): string | undefined {
  if (!host) return undefined

  // Strip port + trailing dot, lowercase.
  const hostname = host.split(':')[0]?.trim().toLowerCase().replace(/\.$/, '')
  if (!hostname) return undefined

  // Local development: host-only cookies (see note above).
  if (hostname === 'localhost' || hostname.endsWith('.localhost')) {
    return undefined
  }

  // Production canonical host. Keep this in sync with
  // `lib/tenancy/host-routing.ts` (CANONICAL_PLATFORM_HOST).
  if (hostname === 'ourechoes.org' || hostname.endsWith('.ourechoes.org')) {
    return '.ourechoes.org'
  }

  // Vercel preview deployments (e.g. our-echoes-git-foo.vercel.app), legacy
  // domains in transit, raw IPs, and anything else fall back to host-only
  // cookies. Each preview is a single host so no sharing is required.
  return undefined
}

/**
 * Supabase auth cookies are written by `@supabase/ssr` under names that all
 * begin with the `sb-` prefix (e.g. `sb-<projectref>-auth-token`, plus its
 * chunked siblings). We deliberately scope the `Domain` attribute change to
 * those names only so we don't accidentally touch unrelated cookies (PostHog,
 * GTM, the `oe_consent` banner cookie, app cookies, etc.).
 */
export function isSupabaseAuthCookieName(name: string): boolean {
  return typeof name === 'string' && name.startsWith('sb-')
}
