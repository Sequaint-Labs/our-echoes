import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getSupabaseCookieOptions } from './config'

let browserClient: SupabaseClient | null = null

export function createClient() {
  if (browserClient) return browserClient

  const isSecure = typeof window !== 'undefined' && window.location.protocol === 'https:'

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
    },
  )

  return browserClient
}
