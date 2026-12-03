import {
  resolveCustomDomainToSlug,
  resolvePrimaryCustomDomainForSlug,
} from '@/lib/domains/resolve-custom-domain'
import {
  HOST_ROUTING_HEADERS,
  buildPrimaryCustomDomainRedirectUrl,
  resolveHostRoutingContext,
  shouldRedirectTenantSubdomainToPrimaryCustomDomain,
} from '@/lib/tenancy/host-routing'
import { updateSession } from '@/lib/supabase/middleware'
import { NextResponse, type NextRequest } from 'next/server'

export async function proxy(request: NextRequest) {
  const hostRouting = resolveHostRoutingContext(
    request.nextUrl,
    request.headers.get('host'),
  )

  if (hostRouting.redirectTo) {
    return NextResponse.redirect(hostRouting.redirectTo, 308)
  }

  let effectiveScope: 'platform' | 'tenant' = hostRouting.scope
  let effectiveTenantSlug: string | null = hostRouting.tenantSlug

  if (hostRouting.reason === 'custom-domain-candidate' && hostRouting.hostname) {
    const resolvedSlug = await resolveCustomDomainToSlug(hostRouting.hostname)
    if (!resolvedSlug) {
      return new NextResponse(
        'This domain is not connected to an active memorial on OurEchoes.org.',
        {
          status: 404,
          headers: { 'content-type': 'text/plain; charset=utf-8' },
        },
      )
    }
    effectiveScope = 'tenant'
    effectiveTenantSlug = resolvedSlug
  } else if (
    hostRouting.reason === 'tenant-host'
    && hostRouting.tenantSlug
    && shouldRedirectTenantSubdomainToPrimaryCustomDomain({
      hostname: hostRouting.hostname,
      method: request.method,
      pathname: request.nextUrl.pathname,
    })
  ) {
    const primaryHostname = await resolvePrimaryCustomDomainForSlug(hostRouting.tenantSlug)
    if (primaryHostname && primaryHostname !== hostRouting.hostname) {
      return NextResponse.redirect(
        buildPrimaryCustomDomainRedirectUrl(request.nextUrl, primaryHostname),
        308,
      )
    }
  }

  const requestHeaders = new Headers(request.headers)
  requestHeaders.set(HOST_ROUTING_HEADERS.scope, effectiveScope)

  if (hostRouting.hostname) {
    requestHeaders.set(HOST_ROUTING_HEADERS.resolvedHost, hostRouting.hostname)
  } else {
    requestHeaders.delete(HOST_ROUTING_HEADERS.resolvedHost)
  }

  if (effectiveScope === 'tenant' && effectiveTenantSlug) {
    requestHeaders.set(HOST_ROUTING_HEADERS.tenantSlug, effectiveTenantSlug)
  } else {
    requestHeaders.delete(HOST_ROUTING_HEADERS.tenantSlug)
  }

  const querySiteSlug = request.nextUrl.searchParams.get('site')?.trim().toLowerCase()
  if (querySiteSlug) {
    requestHeaders.set('x-oe-query-site', querySiteSlug)
  } else {
    requestHeaders.delete('x-oe-query-site')
  }

  return await updateSession(request, requestHeaders)
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - sw.js (service worker probe)
     * - files with an extension (e.g. .js, .css, .png)
     * - images - .svg, .png, .jpg, .jpeg, .gif, .webp
     * Feel free to modify this pattern to include more paths.
     */
    '/((?!_next/static|_next/image|favicon.ico|sw.js|.*\\..*$).*)',
  ],
}
