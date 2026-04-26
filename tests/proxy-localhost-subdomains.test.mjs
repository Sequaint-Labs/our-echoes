import test from "node:test"
import assert from "node:assert/strict"
// host-routing.ts has zero runtime imports, so node --experimental-strip-types
// can load it directly.
import { resolveHostRoutingContext } from "../lib/tenancy/host-routing.ts"

const REQUEST_URL = new URL("http://example.invalid/admin")

test("plain localhost resolves to canonical platform scope", () => {
  const ctx = resolveHostRoutingContext(REQUEST_URL, "localhost")
  assert.equal(ctx.scope, "platform")
  assert.equal(ctx.tenantSlug, null)
  assert.equal(ctx.redirectTo, null)
})

test("localhost with port resolves to canonical platform scope", () => {
  const ctx = resolveHostRoutingContext(REQUEST_URL, "localhost:3000")
  assert.equal(ctx.scope, "platform")
  assert.equal(ctx.tenantSlug, null)
  assert.equal(ctx.redirectTo, null)
})

test("127.0.0.1 resolves to canonical platform scope", () => {
  const ctx = resolveHostRoutingContext(REQUEST_URL, "127.0.0.1:3000")
  assert.equal(ctx.scope, "platform")
  assert.equal(ctx.tenantSlug, null)
  assert.equal(ctx.redirectTo, null)
})

test("peter.localhost extracts 'peter' as tenant slug", () => {
  const ctx = resolveHostRoutingContext(REQUEST_URL, "peter.localhost")
  assert.equal(ctx.scope, "tenant")
  assert.equal(ctx.tenantSlug, "peter")
  assert.equal(ctx.redirectTo, null)
})

test("peter.localhost:3000 extracts 'peter' as tenant slug", () => {
  const ctx = resolveHostRoutingContext(REQUEST_URL, "peter.localhost:3000")
  assert.equal(ctx.scope, "tenant")
  assert.equal(ctx.tenantSlug, "peter")
})

test("reserved label on .localhost falls back to platform without redirect", () => {
  const ctx = resolveHostRoutingContext(REQUEST_URL, "admin.localhost:3000")
  assert.equal(ctx.scope, "platform")
  assert.equal(ctx.tenantSlug, null)
  assert.equal(
    ctx.redirectTo,
    null,
    "local dev must never bounce to https://ourechoes.org",
  )
})

test("peter.ourechoes.org still extracts production tenant slug", () => {
  const ctx = resolveHostRoutingContext(REQUEST_URL, "peter.ourechoes.org")
  assert.equal(ctx.scope, "tenant")
  assert.equal(ctx.tenantSlug, "peter")
})

test("ourechoes.org and www.ourechoes.org resolve to platform", () => {
  for (const host of ["ourechoes.org", "www.ourechoes.org"]) {
    const ctx = resolveHostRoutingContext(REQUEST_URL, host)
    assert.equal(ctx.scope, "platform", `host ${host}`)
    assert.equal(ctx.tenantSlug, null)
    assert.equal(ctx.redirectTo, null)
  }
})

test("legacy ourechoes.com redirects to canonical .org", () => {
  const ctx = resolveHostRoutingContext(REQUEST_URL, "ourechoes.com")
  assert.equal(ctx.scope, "platform")
  assert.ok(ctx.redirectTo, "redirectTo expected on legacy domain")
  // Redirect target is the canonical www host to avoid the apex->www 307 hop
  // at the edge (which breaks Stripe webhooks). See ADR-0022.
  assert.equal(ctx.redirectTo.hostname, "www.ourechoes.org")
})
