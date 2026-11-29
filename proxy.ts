import {
  HOST_ROUTING_HEADERS,
  resolveHostRoutingContext,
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

  const requestHeaders = new Headers(request.headers)
  requestHeaders.set(HOST_ROUTING_HEADERS.scope, hostRouting.scope)

  if (hostRouting.hostname) {
    requestHeaders.set(HOST_ROUTING_HEADERS.resolvedHost, hostRouting.hostname)
  } else {
    requestHeaders.delete(HOST_ROUTING_HEADERS.resolvedHost)
  }

  if (hostRouting.scope === 'tenant' && hostRouting.tenantSlug) {
    requestHeaders.set(HOST_ROUTING_HEADERS.tenantSlug, hostRouting.tenantSlug)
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
