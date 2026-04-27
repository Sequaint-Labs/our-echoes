import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { CookieOptions } from '@supabase/ssr'
import { getSupabaseCookieOptions } from './config'
import {
  getAuthCookieDomain,
  isSupabaseAuthCookieName,
} from '../auth/cookie-domain'

let browserClient: SupabaseClient | null = null

function serializeCookie(
  name: string,
  value: string,
  options: CookieOptions,
): string {
  const parts = [`${name}=${encodeURIComponent(value)}`]
  if (options.domain) parts.push(`Domain=${options.domain}`)
  if (options.path) parts.push(`Path=${options.path}`)
  if (typeof options.maxAge === 'number') parts.push(`Max-Age=${options.maxAge}`)
  if (options.expires) {
    const expires =
      options.expires instanceof Date
        ? options.expires.toUTCString()
        : new Date(options.expires).toUTCString()
    parts.push(`Expires=${expires}`)
  }
  if (options.sameSite) {
    const ss =
      typeof options.sameSite === 'string'
        ? options.sameSite.charAt(0).toUpperCase() + options.sameSite.slice(1)
        : 'Lax'
    parts.push(`SameSite=${ss}`)
  }
  if (options.secure) parts.push('Secure')
  if (options.httpOnly) parts.push('HttpOnly')
  return parts.join('; ')
}

function parseDocumentCookies(): { name: string; value: string }[] {
  if (typeof document === 'undefined' || !document.cookie) return []
  return document.cookie.split(/;\s*/).flatMap((pair) => {
    const eq = pair.indexOf('=')
    if (eq < 0) return []
    const name = pair.slice(0, eq).trim()
    if (!name) return []
    let value = pair.slice(eq + 1)
    try {
      value = decodeURIComponent(value)
    } catch {
      // Leave the raw value if it isn't URI-encoded.
    }
    return [{ name, value }]
  })
}

export function createClient() {
  if (browserClient) return browserClient

  const isSecure =
    typeof window !== 'undefined' && window.location.protocol === 'https:'
  const host =
    typeof window !== 'undefined' ? window.location.host : undefined
  const cookieDomain = getAuthCookieDomain(host)

  browserClient = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      cookieOptions: getSupabaseCookieOptions(isSecure),
      cookies: {
        getAll() {
          return parseDocumentCookies()
        },
        setAll(cookiesToSet) {
          if (typeof document === 'undefined') return
          for (const { name, value, options } of cookiesToSet) {
            // Only widen the Domain for Supabase auth cookies. Same rationale
            // as the server-side wrapper (see lib/supabase/server.ts and
            // ADR-0016). Sign-out clears go through this same path with
            // value=''/maxAge=0, so the Domain attribute matches and the
            // browser actually evicts the cookie.
            if (cookieDomain && isSupabaseAuthCookieName(name)) {
              const isRemoval =
                value === '' || (options as { maxAge?: number }).maxAge === 0
              if (isRemoval) {
                // Clear both host-only and domain-scoped variants so old
                // host-only cookies from before this change roll out are
                // also evicted on signOut.
                document.cookie = serializeCookie(name, '', {
                  ...options,
                  maxAge: 0,
                })
                document.cookie = serializeCookie(name, '', {
                  ...options,
                  maxAge: 0,
                  domain: cookieDomain,
                })
                continue
              }
              // Post-deploy migration: evict any lingering host-only cookie
              // that would otherwise shadow the new domain-scoped one on the
              // host where it was originally minted.
              document.cookie = serializeCookie(name, '', {
                ...options,
                maxAge: 0,
              })
              document.cookie = serializeCookie(name, value, {
                ...options,
                domain: cookieDomain,
              })
              continue
            }
            document.cookie = serializeCookie(name, value, options)
          }
        },
      },
    },
  )

  return browserClient
}
