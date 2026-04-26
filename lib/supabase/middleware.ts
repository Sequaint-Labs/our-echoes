import {
  filterManageableMemorialSites,
  getAccessibleSitesForUser,
} from '@/lib/authz/user-sites'
import {
  getAuthCookieDomain,
  isSupabaseAuthCookieName,
} from '@/lib/auth/cookie-domain'
import { HOST_ROUTING_HEADERS } from '@/lib/tenancy/host-routing'
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { getSupabaseCookieOptions } from './config'

function isSchemaMissingError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false
  const message = "message" in error && typeof error.message === "string" ? error.message : ""
  const code = "code" in error && typeof error.code === "string" ? error.code : ""
  return (
    code === "PGRST205"
    || message.includes("column")
    || message.includes("relation")
    || message.includes("schema cache")
    || message.includes("does not exist")
  )
}

export async function updateSession(
  request: NextRequest,
  requestHeaders?: Headers,
) {
  const forwardedHeaders = requestHeaders ?? request.headers

  // Match the cookie-domain decision used by the browser/server clients so a
  // refresh-driven `setAll` from middleware doesn't write a host-only cookie
  // that shadows the domain-scoped one minted on the apex (ADR-0016).
  const resolvedHost =
    forwardedHeaders.get(HOST_ROUTING_HEADERS.resolvedHost) ??
    forwardedHeaders.get('host') ??
    request.headers.get('host')
  const cookieDomain = getAuthCookieDomain(resolvedHost)

  let supabaseResponse = NextResponse.next({
    request: {
      headers: forwardedHeaders,
    },
  })

  // Only run auth lookups on routes that actually require auth.
  // This avoids unnecessary Supabase fetches for public pages/assets.
  const protectedPaths = ['/contribute', '/my-contributions']
  const isProtectedPath = protectedPaths.some(path =>
    request.nextUrl.pathname.startsWith(path)
  )
  const isAdminPath = request.nextUrl.pathname.startsWith('/admin')

  if (!isProtectedPath && !isAdminPath) {
    return supabaseResponse
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: getSupabaseCookieOptions(request.nextUrl.protocol === 'https:'),
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          )
          supabaseResponse = NextResponse.next({
            request: {
              headers: forwardedHeaders,
            },
          })
          cookiesToSet.forEach(({ name, value, options }) => {
            if (cookieDomain && isSupabaseAuthCookieName(name)) {
              const isRemoval =
                value === '' || (options as { maxAge?: number }).maxAge === 0
              if (isRemoval) {
                supabaseResponse.cookies.set(name, '', {
                  ...options,
                  domain: undefined,
                })
                supabaseResponse.cookies.set(name, '', {
                  ...options,
                  domain: cookieDomain,
                })
                return
              }
              // Evict any lingering host-only sb-* cookie before writing the
              // domain-scoped variant so refreshes don't end up with both.
              supabaseResponse.cookies.set(name, '', {
                ...options,
                domain: undefined,
                maxAge: 0,
              })
              supabaseResponse.cookies.set(name, value, {
                ...options,
                domain: cookieDomain,
              })
              return
            }
            supabaseResponse.cookies.set(name, value, options)
          })
        },
      },
    },
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (isProtectedPath && !user) {
    const url = request.nextUrl.clone()
    url.pathname = '/auth/login'
    url.searchParams.set('redirect', request.nextUrl.pathname)
    return NextResponse.redirect(url)
  }

  // Suspended accounts cannot access protected/member or admin paths.
  if (user && (isProtectedPath || isAdminPath)) {
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("is_suspended")
      .eq("id", user.id)
      .maybeSingle()

    if (!profileError && profile?.is_suspended) {
      const url = request.nextUrl.clone()
      url.pathname = '/'
      url.searchParams.set("suspended", "1")
      return NextResponse.redirect(url)
    }

    if (profileError && !isSchemaMissingError(profileError)) {
      console.error("Failed to check suspension state:", profileError)
    }
  }

  // Platform admin routes use canonical platform memberships, with
  // a backwards-compatible fallback while older schemas are still deployed.
  if (isAdminPath) {
    if (!user) {
      const url = request.nextUrl.clone()
      url.pathname = '/auth/login'
      url.searchParams.set('redirect', request.nextUrl.pathname)
      return NextResponse.redirect(url)
    }

    // /admin must be reachable by both platform managers (apex picker /
    // platform-wide tooling) and memorial owners/admins (per-tenant dashboard
    // on `<slug>.ourechoes.org/admin`). The admin layout enforces tenant-
    // specific access; the middleware just gates out users with no admin
    // surface at all.
    const { isPlatformManager, memorialMemberships } =
      await getAccessibleSitesForUser(supabase, user.id)
    const canAccessAdmin =
      isPlatformManager
      || filterManageableMemorialSites(memorialMemberships).length > 0
    if (!canAccessAdmin) {
      const url = request.nextUrl.clone()
      url.pathname = '/'
      return NextResponse.redirect(url)
    }
  }

  return supabaseResponse
}
