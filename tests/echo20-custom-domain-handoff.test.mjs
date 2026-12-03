import test from "node:test"
import assert from "node:assert/strict"

import {
  createCustomDomainHandoffToken,
  verifyCustomDomainHandoffToken,
} from "../lib/auth/custom-domain-handoff.mjs"
import {
  buildPrimaryCustomDomainRedirectUrl,
  resolveHostRoutingContext,
  shouldRedirectTenantSubdomainToPrimaryCustomDomain,
} from "../lib/tenancy/host-routing.ts"

const TEST_SECRET = "test-custom-domain-handoff-secret-32-chars!"

test("custom-domain-handoff: sign/verify round-trip, hostname binding, expiry, and tamper rejection", () => {
  const now = 1_700_000_000_000
  const token = createCustomDomainHandoffToken(
    {
      hostname: "peter.tudhopenelson.com",
      nextPath: "/gallery?item=123",
      accessToken: "acc-tok",
      refreshToken: "ref-tok",
    },
    { secret: TEST_SECRET, nowMs: now, ttlMs: 60_000 },
  )

  const okRes = verifyCustomDomainHandoffToken(token, {
    secret: TEST_SECRET,
    expectedHostname: "peter.tudhopenelson.com",
    nowMs: now + 5_000,
  })
  assert.equal(okRes.ok, true)
  assert.equal(okRes.payload.hostname, "peter.tudhopenelson.com")
  assert.equal(okRes.payload.nextPath, "/gallery?item=123")
  assert.equal(okRes.payload.accessToken, "acc-tok")
  assert.equal(okRes.payload.refreshToken, "ref-tok")

  const hostMismatch = verifyCustomDomainHandoffToken(token, {
    secret: TEST_SECRET,
    expectedHostname: "evil.example.com",
    nowMs: now + 5_000,
  })
  assert.equal(hostMismatch.ok, false)

  const expired = verifyCustomDomainHandoffToken(token, {
    secret: TEST_SECRET,
    expectedHostname: "peter.tudhopenelson.com",
    nowMs: now + 61_000,
  })
  assert.equal(expired.ok, false)
  assert.equal(expired.code, "token_expired")

  const tampered = `${token.slice(0, -4)}xxxx`
  const invalidSig = verifyCustomDomainHandoffToken(tampered, {
    secret: TEST_SECRET,
    expectedHostname: "peter.tudhopenelson.com",
    nowMs: now + 5_000,
  })
  assert.equal(invalidSig.ok, false)
  assert.equal(invalidSig.code, "invalid_signature")
})

test("host-routing: classifies custom domain candidates and gates primary domain redirects safely", () => {
  const candidate = resolveHostRoutingContext(
    new URL("https://peter.tudhopenelson.com/about"),
    "peter.tudhopenelson.com",
  )
  assert.equal(candidate.reason, "custom-domain-candidate")
  assert.equal(candidate.hostname, "peter.tudhopenelson.com")

  assert.equal(
    shouldRedirectTenantSubdomainToPrimaryCustomDomain({
      hostname: "peter.ourechoes.org",
      method: "GET",
      pathname: "/gallery",
    }),
    true,
  )
  assert.equal(
    shouldRedirectTenantSubdomainToPrimaryCustomDomain({
      hostname: "peter.ourechoes.org",
      method: "GET",
      pathname: "/admin/site-settings",
    }),
    false,
  )
  assert.equal(
    shouldRedirectTenantSubdomainToPrimaryCustomDomain({
      hostname: "peter.ourechoes.org",
      method: "POST",
      pathname: "/gallery",
    }),
    false,
  )

  const redirected = buildPrimaryCustomDomainRedirectUrl(
    new URL("https://peter.ourechoes.org/messages?x=1"),
    "peter.tudhopenelson.com",
  )
  assert.equal(redirected.toString(), "https://peter.tudhopenelson.com/messages?x=1")
})
