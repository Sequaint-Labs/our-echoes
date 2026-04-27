import { createServerClient } from '@supabase/ssr'
import { cookies, headers } from 'next/headers'
import { getSupabaseCookieOptions, hasSupabasePublicEnv } from './config'
import {
  getAuthCookieDomain,
  isSupabaseAuthCookieName,
} from '../auth/cookie-domain'

/**
 * Especially important if using Fluid compute: Don't put this client in a
 * global variable. Always create a new client within each function when using
 * it.
 */
export async function createClient() {
  const cookieStore = await cookies()
  const isSecure = process.env.NODE_ENV === 'production'

  if (!hasSupabasePublicEnv()) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY')
  }

  // Resolve the request host so we can scope auth cookies to the platform
  // apex (`.ourechoes.org` / `.localhost`). Without a `Domain` attribute the
  // session minted on `alex.ourechoes.org` would not be sent to
  // `<rename>.ourechoes.org` after a subdomain-rename redirect, leaving the
  // user logged out. See ADR-0016.
  const headerStore = await headers()
  const host =
    headerStore.get('x-ourechoes-resolved-host') ?? headerStore.get('host')
  const cookieDomain = getAuthCookieDomain(host)

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: getSupabaseCookieOptions(isSecure),
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              // Only widen the Domain for Supabase auth cookies; never touch
              // other writes (PostHog, GTM, oe_consent, app cookies).
              if (cookieDomain && isSupabaseAuthCookieName(name)) {
                // Defensive cleanup for the post-deploy migration: any
                // pre-existing host-only cookie (set before this change
                // shipped) would silently shadow the new domain-scoped cookie
                // on the host where it was originally minted. Evict it by
                // first writing a host-only Max-Age=0 with NO Domain.
                // Supabase's signOut path also relies on the same Domain
                // matching for clears — so we always supply `domain` here.
                if (value === '' || (options as { maxAge?: number }).maxAge === 0) {
                  // This is a remove; clear both scopes to be safe.
                  cookieStore.set(name, '', { ...options, domain: undefined })
                  cookieStore.set(name, '', { ...options, domain: cookieDomain })
                  return
                }
                cookieStore.set(name, '', {
                  ...options,
                  domain: undefined,
                  maxAge: 0,
                })
                cookieStore.set(name, value, { ...options, domain: cookieDomain })
                return
              }
              cookieStore.set(name, value, options)
            })
          } catch {
            // The "setAll" method was called from a Server Component.
            // This can be ignored if you have middleware refreshing
            // user sessions.
          }
        },
      },
    },
  )
}
