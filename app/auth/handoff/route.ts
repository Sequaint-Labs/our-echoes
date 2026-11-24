import { createServerClient } from "@supabase/ssr"
import { type NextRequest, NextResponse } from "next/server"
import { verifyCustomDomainHandoffToken } from "@/lib/auth/custom-domain-handoff.mjs"
import { resolveCustomDomainToSlug } from "@/lib/domains/resolve-custom-domain"
import { getSiteOriginFromRequest, normalizePostAuthPath } from "@/lib/site-url"
import { getSupabaseCookieOptions } from "@/lib/supabase/config"
import { HOST_ROUTING_HEADERS } from "@/lib/tenancy/host-routing"
import { logActivity, logAuth } from "@/lib/activity-log"

const POST_AUTH_REDIRECT_COOKIE = "ourechoes_post_auth_next"

function createSupabaseForHandoffResponse(request: NextRequest, response: NextResponse) {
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

function clearPostAuthRedirectCookie(response: NextResponse) {
  response.cookies.set({
    name: POST_AUTH_REDIRECT_COOKIE,
    value: "",
    path: "/",
    maxAge: 0,
  })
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

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url)
  const siteOrigin = getSiteOriginFromRequest(requestUrl)
  const currentHost =
    request.headers.get(HOST_ROUTING_HEADERS.resolvedHost)
    ?? request.headers.get("host")
    ?? requestUrl.hostname

  const toError = (reason: string) => {
    const response = NextResponse.redirect(
      `${siteOrigin}/auth/error?reason=${encodeURIComponent(reason)}`,
    )
    response.headers.set("Cache-Control", "no-store")
    response.headers.set("Referrer-Policy", "no-referrer")
    clearPostAuthRedirectCookie(response)
    return response
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return toError("server_configuration")
  }

  const token = requestUrl.searchParams.get("token")
  const verified = verifyCustomDomainHandoffToken(token, {
    expectedHostname: currentHost,
  })

  if (!verified.ok || !verified.payload) {
    const failCode = !verified.ok ? verified.code : "invalid_handoff_token"
    await logActivity({
      action: "user_login_failed",
      targetType: "auth",
      details: {
        stage: "custom_domain_handoff",
        code: failCode,
        host: currentHost,
      },
    })
    return toError(failCode || "invalid_handoff_token")
  }

  const payload = verified.payload
  const resolvedSlug = await resolveCustomDomainToSlug(payload.hostname)
  if (!resolvedSlug) {
    return toError("unknown_custom_domain")
  }

  const effectiveNextPath = normalizePostAuthPath(
    payload.nextPath !== "/"
      ? payload.nextPath
      : getCookieRedirectPath(request),
  )

  const response = NextResponse.redirect(`${siteOrigin}${effectiveNextPath}`)
  response.headers.set("Cache-Control", "no-store")
  response.headers.set("Referrer-Policy", "no-referrer")
  clearPostAuthRedirectCookie(response)

  const supabase = createSupabaseForHandoffResponse(request, response)

  if (payload.accessToken && payload.refreshToken) {
    const { error } = await supabase.auth.setSession({
      access_token: payload.accessToken,
      refresh_token: payload.refreshToken,
    })
    if (error) {
      await logAuth(null, "user_login_failed", undefined, {
        stage: "custom_domain_handoff_set_session",
        reason: error.message,
      })
      return toError(error.message)
    }
  } else if (payload.tokenHash && payload.otpType) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: payload.tokenHash,
      type: payload.otpType as "email" | "magiclink" | "recovery",
    })
    if (error) {
      await logAuth(null, "user_login_failed", undefined, {
        stage: "custom_domain_handoff_verify_otp",
        reason: error.message,
      })
      return toError(error.message)
    }
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()
  await logAuth(user?.id || null, "user_login", user?.email, {
    stage: "custom_domain_handoff",
    hostname: payload.hostname,
  })

  return response
}
