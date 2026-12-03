import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto"
import { normalizeCustomHostname } from "../domains/custom-domains-core.mjs"

export const DEFAULT_HANDOFF_TTL_MS = 60_000
const TOKEN_VERSION = "v1"

function normalizeSafePath(raw) {
  if (typeof raw !== "string" || !raw.trim()) return "/"
  let path = raw.trim()
  for (let i = 0; i < 2; i++) {
    try {
      const decoded = decodeURIComponent(path)
      if (decoded === path) break
      path = decoded
    } catch {
      break
    }
  }
  if (!path.startsWith("/") || path.startsWith("//")) return "/"
  return path
}

export function getAuthHandoffSecret(env = process.env) {
  const explicit = typeof env?.AUTH_HANDOFF_SECRET === "string" ? env.AUTH_HANDOFF_SECRET.trim() : ""
  if (explicit) return explicit
  const serviceKey =
    typeof env?.SUPABASE_SERVICE_ROLE_KEY === "string" ? env.SUPABASE_SERVICE_ROLE_KEY.trim() : ""
  return serviceKey
}

function deriveKeys(secret) {
  const encKey = createHash("sha256")
    .update("ourechoes-custom-domain-handoff-enc:")
    .update(secret)
    .digest()
  const macKey = createHash("sha256")
    .update("ourechoes-custom-domain-handoff-mac:")
    .update(secret)
    .digest()
  return { encKey, macKey }
}

export function createCustomDomainHandoffToken(payload, options = {}) {
  const secret = String(options.secret ?? getAuthHandoffSecret()).trim()
  if (!secret || secret.length < 16) {
    throw new Error("Missing or weak AUTH_HANDOFF_SECRET / SUPABASE_SERVICE_ROLE_KEY.")
  }

  const hostResult = normalizeCustomHostname(payload?.hostname)
  if (!hostResult.ok) {
    throw new Error(`Invalid custom domain for handoff: ${hostResult.error}`)
  }

  const nextPath = normalizeSafePath(payload?.nextPath)
  const accessToken = typeof payload?.accessToken === "string" ? payload.accessToken.trim() : ""
  const refreshToken = typeof payload?.refreshToken === "string" ? payload.refreshToken.trim() : ""
  const tokenHash = typeof payload?.tokenHash === "string" ? payload.tokenHash.trim() : ""
  const otpType = typeof payload?.otpType === "string" ? payload.otpType.trim() : ""

  const hasSessionPair = Boolean(accessToken && refreshToken)
  const hasOtpPair = Boolean(tokenHash && otpType)
  if (!hasSessionPair && !hasOtpPair) {
    throw new Error("Handoff token requires either accessToken+refreshToken or tokenHash+otpType.")
  }

  const nowMs = typeof options.nowMs === "number" ? options.nowMs : Date.now()
  const ttlMs = typeof options.ttlMs === "number" && options.ttlMs > 0
    ? options.ttlMs
    : DEFAULT_HANDOFF_TTL_MS
  const expMs = nowMs + ttlMs

  const claims = {
    h: hostResult.hostname,
    n: nextPath,
    iat: nowMs,
    exp: expMs,
    ...(hasSessionPair ? { at: accessToken, rt: refreshToken } : {}),
    ...(hasOtpPair ? { th: tokenHash, ot: otpType } : {}),
  }

  const { encKey, macKey } = deriveKeys(secret)
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", encKey, iv)
  cipher.setAAD(Buffer.from(`${TOKEN_VERSION}:${hostResult.hostname}`, "utf8"))
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(claims), "utf8"),
    cipher.final(),
  ])
  const authTag = cipher.getAuthTag()

  const body = [
    TOKEN_VERSION,
    iv.toString("base64url"),
    ciphertext.toString("base64url"),
    authTag.toString("base64url"),
  ].join(".")

  const mac = createHmac("sha256", macKey).update(body).digest("base64url")
  return `${body}.${mac}`
}

/**
 * @param {string | null | undefined} token
 * @param {{ secret?: string, expectedHostname?: string, nowMs?: number }} [options]
 * @returns {{ ok: true, payload: { hostname: string, nextPath: string, accessToken: string | null, refreshToken: string | null, tokenHash: string | null, otpType: string | null, iat: number, exp: number } } | { ok: false, code: string, error: string }}
 */
export function verifyCustomDomainHandoffToken(token, options = {}) {
  if (typeof token !== "string" || !token.trim()) {
    return { ok: false, code: "missing_token", error: "Missing handoff token." }
  }

  const secret = String(options.secret ?? getAuthHandoffSecret()).trim()
  if (!secret || secret.length < 16) {
    return { ok: false, code: "missing_secret", error: "Server auth handoff secret is not configured." }
  }

  const expectedHostRes = normalizeCustomHostname(options.expectedHostname)
  if (!expectedHostRes.ok) {
    return { ok: false, code: "invalid_expected_host", error: "Invalid request host for auth handoff." }
  }
  const expectedHostname = expectedHostRes.hostname

  const parts = token.trim().split(".")
  if (parts.length !== 5 || parts[0] !== TOKEN_VERSION) {
    return { ok: false, code: "malformed_token", error: "Malformed handoff token." }
  }

  const [version, ivB64, cipherB64, tagB64, macB64] = parts
  const signedBody = `${version}.${ivB64}.${cipherB64}.${tagB64}`

  const { encKey, macKey } = deriveKeys(secret)
  const expectedMac = createHmac("sha256", macKey).update(signedBody).digest()
  let providedMac
  try {
    providedMac = Buffer.from(macB64, "base64url")
  } catch {
    return { ok: false, code: "invalid_signature", error: "Invalid handoff signature." }
  }

  if (
    providedMac.length !== expectedMac.length
    || !timingSafeEqual(providedMac, expectedMac)
  ) {
    return { ok: false, code: "invalid_signature", error: "Invalid handoff signature." }
  }

  let claims
  try {
    const iv = Buffer.from(ivB64, "base64url")
    const ciphertext = Buffer.from(cipherB64, "base64url")
    const authTag = Buffer.from(tagB64, "base64url")
    if (iv.length !== 12 || authTag.length !== 16) {
      return { ok: false, code: "malformed_token", error: "Malformed handoff cipher parameters." }
    }
    const decipher = createDecipheriv("aes-256-gcm", encKey, iv)
    decipher.setAAD(Buffer.from(`${TOKEN_VERSION}:${expectedHostname}`, "utf8"))
    decipher.setAuthTag(authTag)
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8")
    claims = JSON.parse(decrypted)
  } catch {
    return { ok: false, code: "decrypt_failed", error: "Handoff token verification failed." }
  }

  if (!claims || typeof claims !== "object") {
    return { ok: false, code: "malformed_payload", error: "Invalid handoff payload." }
  }

  if (claims.h !== expectedHostname) {
    return { ok: false, code: "hostname_mismatch", error: "Handoff token does not match this domain." }
  }

  const nowMs = typeof options.nowMs === "number" ? options.nowMs : Date.now()
  if (typeof claims.exp !== "number" || nowMs >= claims.exp) {
    return { ok: false, code: "token_expired", error: "Sign-in handoff token has expired. Please request a new link." }
  }
  if (typeof claims.iat !== "number" || claims.iat > nowMs + 10_000) {
    return { ok: false, code: "invalid_timestamp", error: "Invalid handoff timestamp." }
  }

  const nextPath = normalizeSafePath(claims.n)
  const accessToken = typeof claims.at === "string" ? claims.at : null
  const refreshToken = typeof claims.rt === "string" ? claims.rt : null
  const tokenHash = typeof claims.th === "string" ? claims.th : null
  const otpType = typeof claims.ot === "string" ? claims.ot : null

  if (!(accessToken && refreshToken) && !(tokenHash && otpType)) {
    return { ok: false, code: "missing_credentials", error: "Handoff token missing session credentials." }
  }

  return {
    ok: true,
    payload: {
      hostname: claims.h,
      nextPath,
      accessToken,
      refreshToken,
      tokenHash,
      otpType,
      iat: claims.iat,
      exp: claims.exp,
    },
  }
}
