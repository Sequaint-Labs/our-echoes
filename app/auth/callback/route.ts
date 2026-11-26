import { createServerClient } from "@supabase/ssr"
import { type NextRequest, NextResponse } from "next/server"
import { getSiteOriginFromRequest, normalizePostAuthPath } from "@/lib/site-url"
import { createAdminClient } from "@/lib/supabase/admin"
import { getSupabaseCookieOptions } from "@/lib/supabase/config"
import { logActivity, logAuth } from "@/lib/activity-log"

const POST_AUTH_REDIRECT_COOKIE = "ourechoes_post_auth_next"

async function markUserEmailVerifiedByLink(user: {
  id?: string
  app_metadata?: Record<string, unknown>
} | null) {
  if (!user?.id) return
  if (user.app_metadata?.email_verified_by_link === true) return
  try {
    const admin = createAdminClient()
    await admin.auth.admin.updateUserById(user.id, {
      app_metadata: {
        ...(user.app_metadata ?? {}),
        email_verified_by_link: true,
      },
    })
  } catch {
    // Best-effort; never block sign-in if service role is absent or transient error occurs.
  }
}

/**
 * Route handlers must attach auth cookies to the same NextResponse that is
 * returned. Using cookies() from next/headers here can fail to merge session
 * cookies onto a NextResponse.redirect, which breaks PKCE and surfaces as 500s.
 */
function createSupabaseForRouteResponse(request: NextRequest, response: NextResponse) {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: getSupabaseCookieOptions(new URL(request.url).protocol === "https:"),
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options)
          })
        },
      },
    },
  )
}

function getCookieRedirectPath(request: NextRequest): string {
  const cookieValue = request.cookies.get(POST_AUTH_REDIRECT_COOKIE)?.value
  if (!cookieValue) return "/"
  try {
    return decodeURIComponent(cookieValue)
  } catch {
    return cookieValue
  }
}

function clearPostAuthRedirectCookie(response: NextResponse) {
  response.cookies.set({
    name: POST_AUTH_REDIRECT_COOKIE,
    value: "",
    path: "/",
    maxAge: 0,
  })
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url)
  const { searchParams } = requestUrl

  const code = searchParams.get("code")
  const token_hash = searchParams.get("token_hash")
  const type = searchParams.get("type")
  const siteOrigin = getSiteOriginFromRequest(requestUrl)
  const safePath = normalizePostAuthPath(searchParams.get("next") ?? getCookieRedirectPath(request))
  const successUrl = `${siteOrigin}${safePath}`
  const toError = (reason: string) => {
    const response = NextResponse.redirect(`${siteOrigin}/auth/error?reason=${encodeURIComponent(reason)}`)
    clearPostAuthRedirectCookie(response)
    return response
  }
  const ipAddress = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null
  const userAgent = request.headers.get("user-agent") || null

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    console.error("[auth/callback] missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY")
    await logActivity({
      action: "user_login_failed",
      targetType: "auth",
      details: { stage: "server_config", reason: "missing_supabase_env" },
      ipAddress,
      userAgent,
    })
    return toError("server_configuration")
  }

  try {
    // ── PKCE flow (code exchange) ───────────────────────────────────────
    if (code) {
      const response = NextResponse.redirect(successUrl)
      clearPostAuthRedirectCookie(response)
      const supabase = createSupabaseForRouteResponse(request, response)
      const { error } = await supabase.auth.exchangeCodeForSession(code)
      if (error) {
        console.error("[auth/callback] exchangeCodeForSession error:", error.message)
        await logAuth(null, "user_login_failed", undefined, {
          stage: "exchange_code",
          reason: error.message,
        })
        return toError(error.message)
      }
      const { data: { user } } = await supabase.auth.getUser()
      await markUserEmailVerifiedByLink(user)
      await logAuth(user?.id || null, "user_login", user?.email)
      return response
    }

    // ── Magic link / email OTP / password recovery flow (token_hash) ─────
    if (token_hash && type) {
      // For password recovery, redirect to the update-password page
      const isRecovery = type === "recovery"
      const redirectUrl = isRecovery 
        ? `${siteOrigin}/auth/update-password`
        : successUrl
      
      const response = NextResponse.redirect(redirectUrl)
      clearPostAuthRedirectCookie(response)
      const supabase = createSupabaseForRouteResponse(request, response)
      const { error } = await supabase.auth.verifyOtp({
        token_hash,
        type: type as "email" | "magiclink" | "recovery",
      })
      if (error) {
        console.error("[auth/callback] verifyOtp error:", error.message)
        await logAuth(null, "user_login_failed", undefined, {
          stage: "verify_otp",
          reason: error.message,
          otpType: type,
        })
        return toError(error.message)
      }
      const { data: { user } } = await supabase.auth.getUser()
      await markUserEmailVerifiedByLink(user)
      await logAuth(user?.id || null, "user_login", user?.email)
      return response
    }

    await logActivity({
      action: "user_login_failed",
      targetType: "auth",
      details: { stage: "missing_params", reason: "missing code/token_hash" },
      ipAddress,
      userAgent,
    })
    return toError("missing_params")
  } catch (e) {
    console.error("[auth/callback] unhandled error:", e)
    const message = e instanceof Error ? e.message : "unexpected_error"
    await logActivity({
      action: "user_login_failed",
      targetType: "auth",
      details: { stage: "exception", reason: message },
      ipAddress,
      userAgent,
    })
    return toError(message)
  }
}
