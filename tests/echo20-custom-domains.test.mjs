import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import {
  VERCEL_APEX_A_TARGET,
  VERCEL_CNAME_TARGET,
  addCustomDomainWithDeps,
  computeDnsInstructions,
  normalizeCustomHostname,
  removeCustomDomainWithDeps,
  setPrimaryCustomDomainWithDeps,
  splitApexAndSubdomain,
  verifyCustomDomainWithDeps,
} from "../lib/domains/custom-domains-core.mjs"

function makeAuthClient({ userId, platformRoles = [], siteRolesBySite = {} }) {
  return {
    auth: {
      async getUser() {
        return { data: { user: userId ? { id: userId } : null } }
      },
    },
    from(table) {
      if (table === "platform_memberships") {
        return {
          select() {
            return {
              eq() {
                return Promise.resolve({
                  data: platformRoles.map((role) => ({ role, suspended_at: null })),
                  error: null,
                })
              },
            }
          },
        }
      }
      if (table === "site_memberships") {
        return {
          select() {
            return {
              eq(_c, u) {
                return {
                  eq(_c2, s) {
                    const roles = u === userId ? (siteRolesBySite[s] ?? []) : []
                    return Promise.resolve({
                      data: roles.map((role) => ({ role, suspended_at: null })),
                      error: null,
                    })
                  },
                }
              },
            }
          },
        }
      }
      throw new Error(`Unexpected auth table: ${table}`)
    },
  }
}

function makeDomainAdmin({ sites = {}, domains = [] } = {}) {
  const domainRows = domains.map((d) => ({ ...d }))
  const logs = []
  let seq = 1

  return {
    __domains: domainRows,
    __logs: logs,
    from(table) {
      if (table === "sites") {
        return {
          select() {
            return {
              eq(_col, id) {
                return {
                  maybeSingle: async () => ({
                    data: sites[id] ? { ...sites[id] } : null,
                    error: null,
                  }),
                }
              },
            }
          },
        }
      }
      if (table === "site_domains") {
        return {
          select() {
            const filters = {}
            const builder = {
              eq(col, val) {
                filters[col] = val
                return builder
              },
              maybeSingle: async () => {
                const found = domainRows.find((row) =>
                  Object.entries(filters).every(([k, v]) => row[k] === v),
                )
                return { data: found ? { ...found } : null, error: null }
              },
            }
            return builder
          },
          insert(payload) {
            const row = { id: `dom-${seq++}`, ...payload }
            domainRows.push(row)
            return {
              select() {
                return {
                  single: async () => ({ data: { ...row }, error: null }),
                }
              },
            }
          },
          update(patch) {
            const filters = {}
            const builder = {
              eq(col, val) {
                filters[col] = val
                return builder
              },
              select() {
                return {
                  single: async () => {
                    const match = domainRows.find((row) =>
                      Object.entries(filters).every(([k, v]) => row[k] === v),
                    )
                    if (!match) return { data: null, error: { message: "not found" } }
                    Object.assign(match, patch)
                    return { data: { ...match }, error: null }
                  },
                }
              },
              then(resolve, reject) {
                for (const row of domainRows) {
                  if (Object.entries(filters).every(([k, v]) => row[k] === v)) {
                    Object.assign(row, patch)
                  }
                }
                return Promise.resolve({ error: null }).then(resolve, reject)
              },
            }
            return builder
          },
          delete() {
            const filters = {}
            const builder = {
              eq(col, val) {
                filters[col] = val
                return builder
              },
              then(resolve, reject) {
                for (let i = domainRows.length - 1; i >= 0; i -= 1) {
                  if (Object.entries(filters).every(([k, v]) => domainRows[i][k] === v)) {
                    domainRows.splice(i, 1)
                  }
                }
                return Promise.resolve({ error: null }).then(resolve, reject)
              },
            }
            return builder
          },
        }
      }
      if (table === "site_activity_log") {
        return {
          insert(row) {
            logs.push(row)
            return Promise.resolve({ error: null })
          },
        }
      }
      throw new Error(`Unexpected admin table: ${table}`)
    },
  }
}

test("normalizeCustomHostname: validates, strips scheme/port/slash, rejects disallowed hosts", () => {
  const validSub = normalizeCustomHostname("  https://Peter.TudhopeNelson.com/ ")
  assert.equal(validSub.ok, true)
  assert.equal(validSub.hostname, "peter.tudhopenelson.com")
  assert.equal(validSub.isApex, false)
  assert.equal(validSub.subdomainLabel, "peter")

  const validApex = normalizeCustomHostname("rememberingjohn.com:443")
  assert.equal(validApex.ok, true)
  assert.equal(validApex.hostname, "rememberingjohn.com")
  assert.equal(validApex.isApex, true)

  assert.equal(normalizeCustomHostname("192.168.1.1").code, "ip_literal")
  assert.equal(normalizeCustomHostname("peter.ourechoes.org").code, "platform_domain")
  assert.equal(normalizeCustomHostname("test.localhost").code, "reserved_domain")
  assert.equal(normalizeCustomHostname("my-app.vercel.app").code, "reserved_domain")
  assert.equal(normalizeCustomHostname("intranet").code, "single_label")
})

test("splitApexAndSubdomain & computeDnsInstructions handle apex, subdomain, and multi-part TLDs", () => {
  assert.deepEqual(splitApexAndSubdomain("memories.family.co.uk"), {
    apexDomain: "family.co.uk",
    subdomainLabel: "memories",
    isApex: false,
  })
  assert.deepEqual(splitApexAndSubdomain("family.co.za"), {
    apexDomain: "family.co.za",
    subdomainLabel: null,
    isApex: true,
  })

  const subRecords = computeDnsInstructions({
    hostname: "peter.tudhopenelson.com",
    verificationToken: "tok-123",
  })
  assert.ok(subRecords.some((r) => r.type === "CNAME" && r.value === VERCEL_CNAME_TARGET))

  const apexRecords = computeDnsInstructions({
    hostname: "rememberingjohn.com",
    verificationToken: "tok-456",
  })
  assert.ok(apexRecords.some((r) => r.type === "A" && r.value === VERCEL_APEX_A_TARGET))
})

test("custom domains lifecycle: add -> verify -> set primary -> remove enforces auth and state transitions", async () => {
  const admin = makeDomainAdmin({
    sites: { "s-peter": { id: "s-peter", slug: "peter", deleted_at: null } },
  })
  const contributorAuth = makeAuthClient({
    userId: "u-contrib",
    siteRolesBySite: { "s-peter": ["contributor"] },
  })
  const adminAuth = makeAuthClient({
    userId: "u-admin",
    siteRolesBySite: { "s-peter": ["memorial_admin"] },
  })

  const vercelAdapter = {
    async addProjectDomain() {
      return { ok: true, mode: "vercel", verified: false, verification: [] }
    },
    async verifyProjectDomain() {
      return { ok: true, mode: "vercel", verified: true, verification: [] }
    },
    async getDomainConfig() {
      return { ok: true, mode: "vercel", misconfigured: false, configuredBy: "CNAME" }
    },
    async removeProjectDomain() {
      return { ok: true, mode: "vercel" }
    },
  }

  const denied = await addCustomDomainWithDeps(
    { authClient: contributorAuth, adminClientFactory: () => admin, vercelAdapter },
    { siteId: "s-peter", hostname: "peter.tudhopenelson.com" },
  )
  assert.equal(denied.ok, false)

  const added = await addCustomDomainWithDeps(
    {
      authClient: adminAuth,
      adminClientFactory: () => admin,
      vercelAdapter,
      generateToken: () => "verify-tok-1",
    },
    { siteId: "s-peter", hostname: "peter.tudhopenelson.com" },
  )
  assert.equal(added.ok, true)
  assert.equal(added.domain.status, "pending_dns")

  const primaryTooEarly = await setPrimaryCustomDomainWithDeps(
    { authClient: adminAuth, adminClientFactory: () => admin },
    { siteId: "s-peter", domainId: added.domain.id, isPrimary: true },
  )
  assert.equal(primaryTooEarly.ok, false)
  assert.equal(primaryTooEarly.code, "primary_requires_active")

  const verified = await verifyCustomDomainWithDeps(
    { authClient: adminAuth, adminClientFactory: () => admin, vercelAdapter },
    { siteId: "s-peter", domainId: added.domain.id },
  )
  assert.equal(verified.ok, true)
  assert.equal(verified.domain.status, "active")

  const primarySet = await setPrimaryCustomDomainWithDeps(
    { authClient: adminAuth, adminClientFactory: () => admin },
    { siteId: "s-peter", domainId: added.domain.id, isPrimary: true },
  )
  assert.equal(primarySet.ok, true)
  assert.equal(primarySet.domain.is_primary, true)

  const removed = await removeCustomDomainWithDeps(
    { authClient: adminAuth, adminClientFactory: () => admin, vercelAdapter },
    { siteId: "s-peter", domainId: added.domain.id },
  )
  assert.equal(removed.ok, true)
  assert.equal(admin.__domains.length, 0)
})

test("SQL migration enforces site_domains constraints and RLS", () => {
  const sql = readFileSync(
    resolve("supabase/migrations/20261124193500_echo20_custom_domains.sql"),
    "utf8",
  )
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.site_domains/i)
  assert.match(sql, /site_domains_one_primary_per_site_idx/i)
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/i)
  assert.match(sql, /FORCE ROW LEVEL SECURITY/i)
})
