import { HOST_ROUTING_HEADERS } from './host-routing'

export type TenantRequestContext = {
  scope: 'platform' | 'tenant'
  tenantSlug: string | null
  resolvedHost: string | null
}

type HeaderSource = Pick<Headers, 'get'>

export function getTenantRequestContextFromHeaders(
  headers: HeaderSource,
): TenantRequestContext {
  const scopeHeader = headers.get(HOST_ROUTING_HEADERS.scope)
  const scope = scopeHeader === 'tenant' ? 'tenant' : 'platform'
  const tenantSlug = headers.get(HOST_ROUTING_HEADERS.tenantSlug)
  const resolvedHost = headers.get(HOST_ROUTING_HEADERS.resolvedHost)

  return {
    scope,
    tenantSlug: scope === 'tenant' ? tenantSlug : null,
    resolvedHost,
  }
}
