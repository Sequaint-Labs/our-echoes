import test from "node:test"
import assert from "node:assert/strict"

import { setPublishStateWithDeps } from "../app/admin/site-setup/publish-state-core.mjs"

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
                  data: platformRoles.map((r) => ({ role: r, suspended_at: null })),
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
              eq(_col, userVal) {
                const userMatched = userVal === userId
                return {
                  eq(_col2, siteVal) {
                    if (!userMatched) {
                      return Promise.resolve({ data: [], error: null })
                    }
                    const roles = siteRolesBySite[siteVal] ?? []
                    return Promise.resolve({
                      data: roles.map((r) => ({ role: r })),
                      error: null,
                    })
                  },
                }
              },
            }
          },
        }
      }
      throw new Error(`auth client: unexpected table ${table}`)
    },
  }
}

function makeAdminClient({ site } = {}) {
  const log = { updates: [] }
  let current = site ? { ...site } : null
  return {
    __log: log,
    __getSite: () => (current ? { ...current } : null),
    from(table) {
      if (table === "site_activity_log") {
        return {
          insert(row) {
            log.activityInserts = log.activityInserts ?? []
            log.activityInserts.push(row)
            return Promise.resolve({ error: null })
          },
        }
      }
      if (table !== "sites") {
        throw new Error(`admin client: unexpected table ${table}`)
      }
      return {
        select() {
          return {
            eq(_col, val) {
              return {
                maybeSingle() {
                  if (!current || current.id !== val) {
                    return Promise.resolve({ data: null, error: null })
                  }
                  return Promise.resolve({ data: { ...current }, error: null })
                },
              }
            },
          }
        },
        update(payload) {
          return {
            eq(_col, val) {
              if (current && current.id === val) {
                Object.assign(current, payload)
                log.updates.push({ id: val, payload })
              }
              return Promise.resolve({ error: null })
            },
          }
        },
      }
    },
  }
}

const baseSite = {
  id: "site-1",
  slug: "ada",
  published_at: "2026-04-01T00:00:00Z",
}

const draftSite = {
  id: "site-2",
  slug: "draft",
  published_at: null,
}

test("setPublishState: rejects unauthenticated", async () => {
  const r = await setPublishStateWithDeps(
    {
      authClient: makeAuthClient({ userId: null }),
      adminClientFactory: () => makeAdminClient({ site: baseSite }),
    },
    { siteId: "site-1", desiredState: "unpublished" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /signed in/i)
})

test("setPublishState: rejects caller with no roles", async () => {
  const r = await setPublishStateWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1" }),
      adminClientFactory: () => makeAdminClient({ site: baseSite }),
    },
    { siteId: "site-1", desiredState: "unpublished" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /permission/i)
})

test("setPublishState: rejects contributor", async () => {
  const r = await setPublishStateWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["contributor"] },
      }),
      adminClientFactory: () => makeAdminClient({ site: baseSite }),
    },
    { siteId: "site-1", desiredState: "unpublished" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /permission/i)
})

test("setPublishState: rejects invalid desired state", async () => {
  const r = await setPublishStateWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", platformRoles: ["platform_admin"] }),
      adminClientFactory: () => makeAdminClient({ site: baseSite }),
    },
    { siteId: "site-1", desiredState: "weird" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /'published'/i)
})

test("setPublishState: rejects missing site id", async () => {
  const r = await setPublishStateWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", platformRoles: ["platform_admin"] }),
      adminClientFactory: () => makeAdminClient({ site: baseSite }),
    },
    { siteId: "", desiredState: "unpublished" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /target site/i)
})

test("setPublishState: rejects unknown site", async () => {
  const r = await setPublishStateWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", platformRoles: ["platform_admin"] }),
      adminClientFactory: () => makeAdminClient({ site: baseSite }),
    },
    { siteId: "site-unknown", desiredState: "unpublished" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /not found/i)
})

test("setPublishState: memorial_admin can unpublish (published → draft)", async () => {
  const admin = makeAdminClient({ site: baseSite })
  const logged = []
  const r = await setPublishStateWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["memorial_admin"] },
      }),
      adminClientFactory: () => admin,
      logActivity: (p) => logged.push(p),
    },
    { siteId: "site-1", desiredState: "unpublished" },
  )
  assert.equal(r.ok, true)
  assert.equal(r.previousState, "published")
  assert.equal(r.newState, "unpublished")
  assert.equal(r.changed, true)
  assert.equal(admin.__getSite().published_at, null)
  assert.equal(logged[0]?.action, "memorial_unpublished")
  assert.equal(logged[0]?.details.previous_state, "published")
  assert.equal(logged[0]?.details.new_state, "unpublished")
})

test("setPublishState: platform_admin can publish (draft → published)", async () => {
  const admin = makeAdminClient({ site: draftSite })
  const logged = []
  const r = await setPublishStateWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", platformRoles: ["platform_owner"] }),
      adminClientFactory: () => admin,
      logActivity: (p) => logged.push(p),
    },
    { siteId: "site-2", desiredState: "published" },
  )
  assert.equal(r.ok, true)
  assert.equal(r.previousState, "unpublished")
  assert.equal(r.newState, "published")
  assert.ok(admin.__getSite().published_at, "published_at should be set")
  assert.equal(logged[0]?.action, "memorial_published")
})

test("setPublishState: idempotent when already in desired state", async () => {
  const admin = makeAdminClient({ site: baseSite })
  const logged = []
  const r = await setPublishStateWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["memorial_admin"] },
      }),
      adminClientFactory: () => admin,
      logActivity: (p) => logged.push(p),
    },
    { siteId: "site-1", desiredState: "published" },
  )
  assert.equal(r.ok, true)
  assert.equal(r.changed, false)
  assert.equal(logged.length, 0, "no log when no transition")
  assert.equal(admin.__log.updates.length, 0, "no DB write when no transition")
})

test("setPublishState: legacy memorial_owner role normalizes to memorial_admin", async () => {
  const admin = makeAdminClient({ site: baseSite })
  const r = await setPublishStateWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["memorial_owner"] },
      }),
      adminClientFactory: () => admin,
    },
    { siteId: "site-1", desiredState: "unpublished" },
  )
  assert.equal(r.ok, true)
  assert.equal(admin.__getSite().published_at, null)
})

function makeAuthClientWithUser({ user, platformRoles = [], siteRolesBySite = {} }) {
  const base = makeAuthClient({
    userId: user?.id ?? null,
    platformRoles,
    siteRolesBySite,
  })
  return {
    ...base,
    auth: {
      async getUser() {
        return { data: { user } }
      },
    },
  }
}

test("setPublishState: unverified instant-signup memorial_admin is blocked from publishing", async () => {
  const admin = makeAdminClient({ site: draftSite })
  const r = await setPublishStateWithDeps(
    {
      authClient: makeAuthClientWithUser({
        user: {
          id: "u-inst",
          app_metadata: { signup_method: "instant", email_verified_by_link: false },
        },
        siteRolesBySite: { "site-2": ["memorial_admin"] },
      }),
      adminClientFactory: () => admin,
    },
    { siteId: "site-2", desiredState: "published" },
  )
  assert.equal(r.ok, false)
  assert.equal(r.code, "email_unverified")
  assert.match(r.error, /verify your email/i)
  assert.equal(admin.__getSite().published_at, null)
})

test("setPublishState: verified instant-signup memorial_admin can publish", async () => {
  const admin = makeAdminClient({ site: draftSite })
  const r = await setPublishStateWithDeps(
    {
      authClient: makeAuthClientWithUser({
        user: {
          id: "u-inst",
          app_metadata: { signup_method: "instant", email_verified_by_link: true },
        },
        siteRolesBySite: { "site-2": ["memorial_admin"] },
      }),
      adminClientFactory: () => admin,
    },
    { siteId: "site-2", desiredState: "published" },
  )
  assert.equal(r.ok, true)
  assert.ok(admin.__getSite().published_at)
})

test("setPublishState: platform_admin bypasses instant email verification gate", async () => {
  const admin = makeAdminClient({ site: draftSite })
  const r = await setPublishStateWithDeps(
    {
      authClient: makeAuthClientWithUser({
        user: {
          id: "p1",
          app_metadata: { signup_method: "instant", email_verified_by_link: false },
        },
        platformRoles: ["platform_admin"],
      }),
      adminClientFactory: () => admin,
    },
    { siteId: "site-2", desiredState: "published" },
  )
  assert.equal(r.ok, true)
  assert.ok(admin.__getSite().published_at)
})
