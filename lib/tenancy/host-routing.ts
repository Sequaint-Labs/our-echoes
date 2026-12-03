const CANONICAL_PLATFORM_HOST = 'ourechoes.org'
// Outbound redirects target the canonical www host to avoid the apex->www
// 307 hop at the edge (which breaks Stripe webhooks and other no-follow
// integrations). See lib/env/site-origin.ts and ADR-0022.
const CANONICAL_REDIRECT_HOST = 'www.ourechoes.org'

const PLATFORM_HOSTS = new Set([
  CANONICAL_PLATFORM_HOST,
  `www.${CANONICAL_PLATFORM_HOST}`,
])

const LEGACY_PLATFORM_HOSTS = new Set([
  'ourechoes.com',
  'www.ourechoes.com',
])

const RESERVED_TENANT_SLUGS = new Set([
  'www',
  'admin',
  'api',
])

const TENANT_SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
const IPV4_LITERAL_PATTERN = /^(?:\d{1,3}\.){3}\d{1,3}$/
const CUSTOM_FQDN_PATTERN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/

export type HostRoutingResolution =
  | {
      scope: 'platform'
      hostname: string
      tenantSlug: null
      redirectTo: null
      reason: 'platform-host' | 'non-platform-host' | 'custom-domain-candidate'
    }
  | {
      scope: 'tenant'
      hostname: string
      tenantSlug: string
      redirectTo: null
      reason: 'tenant-host'
    }
  | {
      scope: 'platform'
      hostname: string
      tenantSlug: null
      redirectTo: URL
      reason:
        | 'legacy-domain'
        | 'reserved-tenant-slug'
        | 'invalid-tenant-slug'
        | 'unsupported-tenant-host-shape'
    }

function normalizeHostname(hostHeader: string | null | undefined): string {
  if (!hostHeader) return ''
  const trimmed = hostHeader.trim()
  if (trimmed.startsWith('[')) {
    const endBracket = trimmed.indexOf(']')
    return endBracket > 1 ? trimmed.slice(1, endBracket).toLowerCase() : trimmed.toLowerCase()
  }
  if ((trimmed.match(/:/g) ?? []).length > 1) {
    return trimmed.toLowerCase()
  }
  return trimmed.split(':')[0].trim().toLowerCase().replace(/\.$/, '')
}

export function getCanonicalPlatformUrl(url: URL): URL {
  const redirectUrl = new URL(url.toString())
  redirectUrl.protocol = 'https:'
  redirectUrl.hostname = CANONICAL_REDIRECT_HOST
  redirectUrl.port = ''
  return redirectUrl
}

function getTenantSlug(hostname: string): string | null {
  // Production: "<slug>.ourechoes.org".
  if (hostname.endsWith(`.${CANONICAL_PLATFORM_HOST}`)) {
    const labels = hostname.split('.')
    if (labels.length !== 3) return ''
    return labels[0] ?? ''
  }

  // Local development: "<slug>.localhost". The bare host "localhost" is
  // handled separately as the canonical (platform) scope.
  if (hostname.endsWith('.localhost') && hostname !== 'localhost') {
    const labels = hostname.split('.')
    // Expect exactly "<slug>.localhost"; extra labels are unsupported.
    if (labels.length !== 2) return ''
    return labels[0] ?? ''
  }

  return null
}

function isTenantSlugValid(slug: string): boolean {
  return TENANT_SLUG_PATTERN.test(slug)
}

function isReservedTenantSlug(slug: string): boolean {
  return RESERVED_TENANT_SLUGS.has(slug)
}

function isCustomDomainCandidateHostname(hostname: string): boolean {
  if (!hostname || hostname.length < 4 || hostname.length > 253) return false
  if (IPV4_LITERAL_PATTERN.test(hostname) || hostname.includes(':')) return false
  if (
    hostname === 'vercel.app'
    || hostname.endsWith('.vercel.app')
    || hostname.endsWith('.local')
    || hostname.endsWith('.invalid')
    || hostname.endsWith(`.${CANONICAL_PLATFORM_HOST}`)
    || hostname.endsWith('.ourechoes.com')
    || hostname.endsWith('.localhost')
  ) {
    return false
  }
  return CUSTOM_FQDN_PATTERN.test(hostname)
}

export function resolveHostRoutingContext(
  requestUrl: URL,
  hostHeader: string | null | undefined,
): HostRoutingResolution {
  const hostname = normalizeHostname(hostHeader)

  // Bare local hosts and IP loopback always resolve as canonical (platform).
  if (
    !hostname
    || hostname === 'localhost'
    || hostname === '127.0.0.1'
    || hostname === '::1'
  ) {
    return {
      scope: 'platform',
      hostname,
      tenantSlug: null,
      redirectTo: null,
      reason: hostname ? 'platform-host' : 'non-platform-host',
    }
  }

  if (LEGACY_PLATFORM_HOSTS.has(hostname)) {
    return {
      scope: 'platform',
      hostname,
      tenantSlug: null,
      redirectTo: getCanonicalPlatformUrl(requestUrl),
      reason: 'legacy-domain',
    }
  }

  if (PLATFORM_HOSTS.has(hostname)) {
    return {
      scope: 'platform',
      hostname,
      tenantSlug: null,
      redirectTo: null,
      reason: 'platform-host',
    }
  }

  const isLocalhostTenant = hostname.endsWith('.localhost')
  const slug = getTenantSlug(hostname)
  if (slug === null) {
    return {
      scope: 'platform',
      hostname,
      tenantSlug: null,
      redirectTo: null,
      reason: isCustomDomainCandidateHostname(hostname)
        ? 'custom-domain-candidate'
        : 'non-platform-host',
    }
  }

  // Local development never redirects to the canonical production host;
  // unsupported/reserved/invalid tenant labels just fall back to platform scope.
  const localFallback = isLocalhostTenant

  if (!slug) {
    return {
      scope: 'platform',
      hostname,
      tenantSlug: null,
      redirectTo: localFallback ? null : getCanonicalPlatformUrl(requestUrl),
      reason: 'unsupported-tenant-host-shape',
    } as HostRoutingResolution
  }

  if (isReservedTenantSlug(slug)) {
    return {
      scope: 'platform',
      hostname,
      tenantSlug: null,
      redirectTo: localFallback ? null : getCanonicalPlatformUrl(requestUrl),
      reason: 'reserved-tenant-slug',
    } as HostRoutingResolution
  }

  if (!isTenantSlugValid(slug)) {
    return {
      scope: 'platform',
      hostname,
      tenantSlug: null,
      redirectTo: localFallback ? null : getCanonicalPlatformUrl(requestUrl),
      reason: 'invalid-tenant-slug',
    } as HostRoutingResolution
  }

  return {
    scope: 'tenant',
    hostname,
    tenantSlug: slug,
    redirectTo: null,
    reason: 'tenant-host',
  }
}

export function shouldRedirectTenantSubdomainToPrimaryCustomDomain(input: {
  hostname: string
  method: string
  pathname: string
}): boolean {
  const host = input.hostname.toLowerCase()
  if (!host.endsWith(`.${CANONICAL_PLATFORM_HOST}`)) return false

  const upperMethod = input.method.toUpperCase()
  if (upperMethod !== 'GET' && upperMethod !== 'HEAD') return false

  const path = input.pathname || '/'
  const excludedPrefixes = ['/admin', '/api', '/auth', '/platform-admin']
  for (const prefix of excludedPrefixes) {
    if (path === prefix || path.startsWith(`${prefix}/`)) {
      return false
    }
  }
  return true
}

export function buildPrimaryCustomDomainRedirectUrl(
  requestUrl: URL,
  primaryHostname: string,
): URL {
  const target = new URL(requestUrl.toString())
  target.protocol = 'https:'
  target.hostname = primaryHostname.trim().toLowerCase().replace(/\.$/, '')
  target.port = ''
  return target
}

export const HOST_ROUTING_HEADERS = {
  scope: 'x-ourechoes-routing-scope',
  tenantSlug: 'x-ourechoes-tenant-slug',
  resolvedHost: 'x-ourechoes-resolved-host',
} as const
