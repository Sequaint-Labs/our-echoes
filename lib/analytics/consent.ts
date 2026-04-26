export const CONSENT_COOKIE = "oe_consent"
export const CONSENT_VERSION = 1
export const CONSENT_MAX_AGE_DAYS = 180

export type ConsentChoice = {
  analytics: boolean
  marketing: boolean
}

export type StoredConsent = ConsentChoice & {
  v: number
  ts: number
}

function safeParse(raw: string | null): StoredConsent | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as StoredConsent
    if (!parsed || typeof parsed !== "object") return null
    if (parsed.v !== CONSENT_VERSION) return null
    return {
      v: parsed.v,
      ts: typeof parsed.ts === "number" ? parsed.ts : 0,
      analytics: Boolean(parsed.analytics),
      marketing: Boolean(parsed.marketing),
    }
  } catch {
    return null
  }
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null
  const entries = document.cookie ? document.cookie.split("; ") : []
  for (const entry of entries) {
    const [key, ...rest] = entry.split("=")
    if (key === name) {
      try {
        return decodeURIComponent(rest.join("="))
      } catch {
        return null
      }
    }
  }
  return null
}

export function readStoredConsent(): StoredConsent | null {
  if (typeof window === "undefined") return null
  const fromCookie = safeParse(readCookie(CONSENT_COOKIE))
  if (fromCookie) return fromCookie
  try {
    return safeParse(window.localStorage.getItem(CONSENT_COOKIE))
  } catch {
    return null
  }
}

export function writeStoredConsent(choice: ConsentChoice): StoredConsent {
  const value: StoredConsent = {
    v: CONSENT_VERSION,
    ts: Date.now(),
    analytics: Boolean(choice.analytics),
    marketing: Boolean(choice.marketing),
  }
  const serialized = JSON.stringify(value)
  if (typeof document !== "undefined") {
    const maxAge = CONSENT_MAX_AGE_DAYS * 24 * 60 * 60
    const isSecure = process.env.NODE_ENV === "production"
    const parts = [
      `${CONSENT_COOKIE}=${encodeURIComponent(serialized)}`,
      "Path=/",
      `Max-Age=${maxAge}`,
      "SameSite=Lax",
    ]
    if (isSecure) parts.push("Secure")
    document.cookie = parts.join("; ")
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(CONSENT_COOKIE, serialized)
    } catch {
      // localStorage may be unavailable (private mode, quota); cookie is the source of truth.
    }
  }
  return value
}

export function clearStoredConsent(): void {
  if (typeof document !== "undefined") {
    document.cookie = `${CONSENT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(CONSENT_COOKIE)
    } catch {
      // ignore
    }
  }
}
