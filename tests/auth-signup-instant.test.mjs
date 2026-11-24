import test from "node:test"
import assert from "node:assert/strict"
import {
  signUpNewVisitorInstantWithDeps,
  generateInstantPassword,
} from "../app/auth/signup-instant.mjs"

const BASE64URL_RE = /^[A-Za-z0-9_-]+$/

function makeAuthClient({ existingProfile = null, lookupError = null } = {}) {
  const calls = []
  const client = {
    from(table) {
      calls.push({ op: "from", table })
      assert.equal(table, "profiles")
      return {
        select(cols) {
          assert.equal(cols, "id")
          return {
            eq(col, value) {
              assert.equal(col, "email")
              calls.push({ op: "eq", value })
              return {
                async maybeSingle() {
                  return { data: existingProfile, error: lookupError }
                },
              }
            },
          }
        },
      }
    },
  }
  return { client, calls }
}

function makeAdminClient(impl) {
  const calls = []
  return {
    calls,
    client: {
      auth: {
        admin: {
          async createUser(attrs) {
            calls.push(attrs)
            return impl ? impl(attrs) : { data: { user: { id: "user-1" } }, error: null }
          },
        },
      },
    },
  }
}

test("happy path: creates user with email_confirm + metadata, returns base64url password >= 32 chars", async () => {
  const { client: authClient } = makeAuthClient({ existingProfile: null })
  const admin = makeAdminClient()
  const logCalls = []

  const result = await signUpNewVisitorInstantWithDeps(
    {
      authClient,
      adminClientFactory: () => admin.client,
      logActivity: async (params) => {
        logCalls.push(params)
      },
    },
    { email: "  New.User@Example.com  ", fullName: "  Jane Doe  " },
  )

  assert.equal(result.ok, true)
  if (!result.ok) return // type narrowing for the rest of assertions
  assert.equal(result.email, "new.user@example.com")
  assert.ok(typeof result.password === "string")
  assert.ok(result.password.length >= 32, `password too short: ${result.password.length}`)
  assert.match(result.password, BASE64URL_RE, "password must be base64url-safe")

  assert.equal(admin.calls.length, 1)
  const attrs = admin.calls[0]
  assert.equal(attrs.email, "new.user@example.com")
  assert.equal(attrs.email_confirm, true)
  assert.equal(attrs.password, result.password)
  assert.deepEqual(attrs.user_metadata, {
    full_name: "Jane Doe",
    first_name: null,
    last_name: null,
  })
  assert.deepEqual(attrs.app_metadata, {
    signup_method: "instant",
    email_verified_by_link: false,
  })

  assert.equal(logCalls.length, 1)
  assert.equal(logCalls[0].action, "user_signup")
  assert.equal(logCalls[0].userId, "user-1")
  assert.equal(logCalls[0].targetId, "user-1")
  assert.equal(logCalls[0].userName, "Jane Doe")
  assert.equal(logCalls[0].details.email, "new.user@example.com")
  assert.equal(logCalls[0].details.stage, "signup_instant")
  // Plaintext password must never appear in the log payload.
  assert.ok(!JSON.stringify(logCalls[0]).includes(result.password))
})

test("email already registered: returns ok:false and never calls admin createUser", async () => {
  const { client: authClient } = makeAuthClient({
    existingProfile: { id: "existing-user" },
  })
  const admin = makeAdminClient()
  const logCalls = []

  const result = await signUpNewVisitorInstantWithDeps(
    {
      authClient,
      adminClientFactory: () => admin.client,
      logActivity: async (p) => logCalls.push(p),
    },
    { email: "exists@example.com", fullName: "Repeat Visitor" },
  )

  assert.equal(result.ok, false)
  assert.match(result.error, /already exists/i)
  assert.equal(admin.calls.length, 0)
  assert.equal(logCalls.length, 0)
})

test("empty / whitespace fullName: returns validation error", async () => {
  const { client: authClient } = makeAuthClient({ existingProfile: null })
  const admin = makeAdminClient()
  const result = await signUpNewVisitorInstantWithDeps(
    {
      authClient,
      adminClientFactory: () => admin.client,
    },
    { email: "ok@example.com", fullName: "   " },
  )
  assert.equal(result.ok, false)
  assert.match(result.error, /name/i)
  assert.equal(admin.calls.length, 0)
})

test("invalid email: returns validation error", async () => {
  const { client: authClient } = makeAuthClient({ existingProfile: null })
  const admin = makeAdminClient()
  const result = await signUpNewVisitorInstantWithDeps(
    {
      authClient,
      adminClientFactory: () => admin.client,
    },
    { email: "not-an-email", fullName: "Anyone" },
  )
  assert.equal(result.ok, false)
  assert.match(result.error, /valid email/i)
  assert.equal(admin.calls.length, 0)
})

test("admin API failure: returns ok:false and does NOT write activity log", async () => {
  const { client: authClient } = makeAuthClient({ existingProfile: null })
  const admin = makeAdminClient(async () => ({
    data: null,
    error: { message: "rate limit exceeded" },
  }))
  const logCalls = []

  const result = await signUpNewVisitorInstantWithDeps(
    {
      authClient,
      adminClientFactory: () => admin.client,
      logActivity: async (p) => logCalls.push(p),
    },
    { email: "ok@example.com", fullName: "Anyone" },
  )

  assert.equal(result.ok, false)
  assert.match(result.error, /rate limit/)
  assert.equal(logCalls.length, 0)
})

test("activity log is written exactly once on success", async () => {
  const { client: authClient } = makeAuthClient({ existingProfile: null })
  const admin = makeAdminClient()
  let count = 0
  const result = await signUpNewVisitorInstantWithDeps(
    {
      authClient,
      adminClientFactory: () => admin.client,
      logActivity: async () => {
        count += 1
      },
    },
    { email: "ok@example.com", fullName: "Anyone" },
  )
  assert.equal(result.ok, true)
  assert.equal(count, 1)
})

test("default password generator yields base64url string >= 32 chars", () => {
  const a = generateInstantPassword()
  const b = generateInstantPassword()
  assert.ok(a.length >= 32)
  assert.ok(b.length >= 32)
  assert.match(a, BASE64URL_RE)
  assert.notEqual(a, b, "generator should return distinct values")
})

test("rejects instant signup when Turnstile verification fails", async () => {
  const { client: authClient } = makeAuthClient({ existingProfile: null })
  const admin = makeAdminClient()
  const result = await signUpNewVisitorInstantWithDeps(
    {
      authClient,
      adminClientFactory: () => admin.client,
      verifyTurnstile: async () => ({ ok: false, error: "Please complete the human verification check." }),
    },
    { email: "bot@example.com", fullName: "Bot User", turnstileToken: "" },
  )
  assert.equal(result.ok, false)
  assert.match(result.error, /human verification/i)
  assert.equal(admin.calls.length, 0)
})

test("rejects instant signup when rate limit is exceeded", async () => {
  const { client: authClient } = makeAuthClient({ existingProfile: null })
  const admin = makeAdminClient()
  const result = await signUpNewVisitorInstantWithDeps(
    {
      authClient,
      adminClientFactory: () => admin.client,
      checkRateLimit: () => ({ ok: false, remaining: 0, retryAfterSeconds: 60 }),
    },
    { email: "flood@example.com", fullName: "Flood User", clientIp: "203.0.113.10" },
  )
  assert.equal(result.ok, false)
  assert.match(result.error, /Too many sign-up attempts/i)
  assert.equal(admin.calls.length, 0)
})

test("failed Turnstile verification does not consume per-email rate limit quota", async () => {
  const { client: authClient } = makeAuthClient({ existingProfile: null })
  const admin = makeAdminClient()
  const rateLimitKeys = []

  const result = await signUpNewVisitorInstantWithDeps(
    {
      authClient,
      adminClientFactory: () => admin.client,
      verifyTurnstile: async () => ({ ok: false, error: "Please complete the human verification check." }),
      checkRateLimit: (key) => {
        rateLimitKeys.push(key)
        return { ok: true, remaining: 2, retryAfterSeconds: 0 }
      },
    },
    { email: "victim@example.com", fullName: "Attacker", clientIp: "203.0.113.11", turnstileToken: "" },
  )

  assert.equal(result.ok, false)
  assert.deepEqual(rateLimitKeys, ["signup_instant:ip:203.0.113.11"])
  assert.equal(admin.calls.length, 0)
})
