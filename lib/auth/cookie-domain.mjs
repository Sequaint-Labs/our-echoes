// Pure ESM mirror of lib/auth/cookie-domain.ts so node:test specs can import
// the same logic without a TS toolchain. Keep both files in sync.

export function getAuthCookieDomain(host) {
  if (!host) return undefined

  const hostname = String(host)
    .split(':')[0]
    ?.trim()
    .toLowerCase()
    .replace(/\.$/, '')
  if (!hostname) return undefined

  // Local development: host-only cookies. Chromium silently drops Set-Cookie
  // writes with `Domain=localhost`/`Domain=.localhost` because the registered
  // domain for the single-label TLD is empty; Firefox partitions by port.
  // Production `.ourechoes.org` is unaffected. See lib/auth/cookie-domain.ts
  // and ADR-0016 follow-up note.
  if (hostname === 'localhost' || hostname.endsWith('.localhost')) {
    return undefined
  }

  if (hostname === 'ourechoes.org' || hostname.endsWith('.ourechoes.org')) {
    return '.ourechoes.org'
  }

  return undefined
}

export function isSupabaseAuthCookieName(name) {
  return typeof name === 'string' && name.startsWith('sb-')
}
