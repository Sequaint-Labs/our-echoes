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

export type HostRoutingResolution =
  | {
      scope: 'platform'
      hostname: string
      tenantSlug: null
      redirectTo: null
      reason: 'platform-host' | 'non-platform-host'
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
  return hostHeader.split(':')[0].trim().toLowerCase().replace(/\.$/, '')
}

function getCanonicalPlatformUrl(url: URL): URL {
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
      reason: 'non-platform-host',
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

export const HOST_ROUTING_HEADERS = {
  scope: 'x-ourechoes-routing-scope',
  tenantSlug: 'x-ourechoes-tenant-slug',
  resolvedHost: 'x-ourechoes-resolved-host',
} as const
