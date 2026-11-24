import test from "node:test"
import assert from "node:assert/strict"

import { verifyTurnstileTokenWithDeps } from "../lib/security/turnstile-core.mjs"
import { createRateLimiter } from "../lib/security/rate-limit.mjs"

test("turnstile: skips cleanly when secretKey is unset and enforce is false", async () => {
  const res = await verifyTurnstileTokenWithDeps({
    token: null,
    secretKey: "",
    enforce: false,
  })
  assert.equal(res.ok, true)
  assert.equal(res.skipped, true)
})

test("turnstile: fails closed when secretKey is unset and enforce is true", async () => {
  const res = await verifyTurnstileTokenWithDeps({
    token: "tok",
    secretKey: "",
    enforce: true,
  })
  assert.equal(res.ok, false)
  assert.match(res.error, /unavailable/i)
})

test("turnstile: rejects missing token when secretKey is configured", async () => {
  const res = await verifyTurnstileTokenWithDeps({
    token: "   ",
    secretKey: "secret-key",
    enforce: true,
  })
  assert.equal(res.ok, false)
  assert.match(res.error, /human verification/i)
})

test("turnstile: validates success and failure responses from siteverify", async () => {
  const okRes = await verifyTurnstileTokenWithDeps({
    token: "valid-token",
    remoteIp: "203.0.113.5",
    secretKey: "secret-key",
    fetchFn: async (_url, init) => {
      assert.match(init.body, /secret=secret-key/)
      assert.match(init.body, /response=valid-token/)
      assert.match(init.body, /remoteip=203\.0\.113\.5/)
      return { ok: true, json: async () => ({ success: true }) }
    },
  })
  assert.equal(okRes.ok, true)

  const failRes = await verifyTurnstileTokenWithDeps({
    token: "bad-token",
    secretKey: "secret-key",
    fetchFn: async () => ({ ok: true, json: async () => ({ success: false }) }),
  })
  assert.equal(failRes.ok, false)
  assert.match(failRes.error, /verification failed/i)
})

test("rate-limit: blocks requests above limit and resets after window expires", () => {
  let now = 1_000_000
  const limiter = createRateLimiter({ nowFn: () => now })

  assert.equal(limiter.check("k1", { limit: 2, windowMs: 10_000 }).ok, true)
  assert.equal(limiter.check("k1", { limit: 2, windowMs: 10_000 }).ok, true)

  const blocked = limiter.check("k1", { limit: 2, windowMs: 10_000 })
  assert.equal(blocked.ok, false)
  assert.equal(blocked.remaining, 0)
  assert.ok(blocked.retryAfterSeconds >= 1)

  now += 10_001
  assert.equal(limiter.check("k1", { limit: 2, windowMs: 10_000 }).ok, true)
})
