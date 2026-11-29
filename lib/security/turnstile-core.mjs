// Pure ESM Cloudflare Turnstile server-side verification helper.

const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"

export const TURNSTILE_ERRORS = {
  unavailable: "Security verification is temporarily unavailable.",
  missing_token: "Please complete the human verification check.",
  failed: "Security verification failed. Please try again.",
}

/**
 * @param {{
 *   token?: string | null,
 *   remoteIp?: string | null,
 *   secretKey?: string,
 *   enforce?: boolean,
 *   fetchFn?: typeof fetch,
 * }} [params]
 */
export async function verifyTurnstileTokenWithDeps(
  {
    token,
    remoteIp = null,
    secretKey = process.env.TURNSTILE_SECRET_KEY,
    enforce = process.env.NODE_ENV === "production" &&
      Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY),
    fetchFn = fetch,
  } = {},
) {
  const cleanSecret = typeof secretKey === "string" ? secretKey.trim() : ""
  if (!cleanSecret) {
    if (enforce) {
      return { ok: false, error: TURNSTILE_ERRORS.unavailable }
    }
    return { ok: true, skipped: true }
  }

  const cleanToken = typeof token === "string" ? token.trim() : ""
  if (!cleanToken) {
    return { ok: false, error: TURNSTILE_ERRORS.missing_token }
  }

  const body = new URLSearchParams()
  body.set("secret", cleanSecret)
  body.set("response", cleanToken)
  if (typeof remoteIp === "string" && remoteIp.trim()) {
    body.set("remoteip", remoteIp.trim())
  }

  try {
    const response = await fetchFn(TURNSTILE_VERIFY_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    })

    if (!response?.ok) {
      return { ok: false, error: TURNSTILE_ERRORS.failed }
    }

    const payload = await response.json()
    if (payload?.success === true) {
      return { ok: true }
    }

    return { ok: false, error: TURNSTILE_ERRORS.failed }
  } catch {
    return { ok: false, error: TURNSTILE_ERRORS.unavailable }
  }
}
