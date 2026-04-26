import test from "node:test"
import assert from "node:assert/strict"

import {
  addPlatformAdminWithDeps,
  removePlatformAdminWithDeps,
  reinstatePlatformAdminWithDeps,
  suspendPlatformAdminWithDeps,
} from "../app/platform-admin/users/platform-admin-lifecycle.mjs"

// ---------- Mocks ----------

function makeAuthClient({ userId, roles = [] }) {
  return {
    auth: {
      async getUser() {
        return { data: { user: userId ? { id: userId } : null } }
      },
    },
    from(table) {
      assert.equal(table, "platform_memberships")
      return {
        select() {
          return {
            eq() {
              return {
                async then(resolve) {
                  resolve({
                    data: roles.map((r) =>
                      typeof r === "string"
                        ? { role: r, suspended_at: null }
                        : { role: r.role, suspended_at: r.suspended_at ?? null },
                    ),
                    error: null,
                  })
                },
              }
            },
          }
        },
      }
    },
  }
}

function makeAdminClient({
  memberships = new Map(),
  ownerCount = null,
  authUsers = [],
} = {}) {
  const log = []
  const adminClient = {
    auth: {
      admin: {
        async listUsers() {
          return { data: { users: authUsers }, error: null }
        },
        async createUser({ email }) {
          const id = `new-${authUsers.length + 1}`
          authUsers.push({ id, email })
          return { data: { user: { id, email } }, error: null }
        },
      },
    },
    from(table) {
      const ctx = { table, action: null, payload: null, where: {} }
      const builder = {
        select(_cols, opts) {
          ctx.action = "select"
          ctx.opts = opts ?? {}
          return builderWithExec(true)
        },
        upsert(payload) {
          ctx.action = "upsert"
          ctx.payload = payload
          log.push({ ...ctx })
          return execNoData()
        },
        update(payload) {
          ctx.action = "update"
          ctx.payload = payload
          return whereChain()
        },
        delete() {
          ctx.action = "delete"
          return whereChain()
        },
        insert(payload) {
          ctx.action = "insert"
          ctx.payload = payload
          log.push({ ...ctx })
          return execNoData()
        },
      }
      function whereChain() {
        return {
          eq(col, val) {
            ctx.where[col] = val
            log.push({ ...ctx })
            return execNoData()
          },
        }
      }
      function builderWithExec(returningRows) {
        return {
          eq(col, val) {
            ctx.where[col] = val
            return {
              maybeSingle() {
                if (table === "platform_memberships") {
                  const row = memberships.get(ctx.where.user_id) ?? null
                  return Promise.resolve({ data: row, error: null })
                }
                return Promise.resolve({ data: null, error: null })
              },
              is(col2, val2) {
                ctx.where[col2] = val2
                return {
                  then(resolve) {
                    if (table === "platform_memberships" && ctx.opts?.head) {
                      resolve({ count: ownerCount ?? 0, error: null })
                      return
                    }
                    resolve({ count: 0, error: null })
                  },
                }
              },
            }
          },
        }
      }
      function execNoData() {
        return {
          then(resolve) {
            resolve({ error: null })
          },
          eq(col, val) {
            ctx.where[col] = val
            return execNoData()
          },
        }
      }
      return builder
    },
    __log: log,
  }
  return adminClient
}

// ---------- Tests ----------

test("addPlatformAdmin: rejects unauthenticated", async () => {
  const result = await addPlatformAdminWithDeps(
    {
      authClient: makeAuthClient({ userId: null }),
      adminClientFactory: () => makeAdminClient(),
    },
    { email: "x@example.com", role: "platform_admin" },
  )
  assert.equal(result.ok, false)
  assert.match(result.error, /signed in/i)
})

test("addPlatformAdmin: rejects callers without platform role", async () => {
  const result = await addPlatformAdminWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: [] }),
      adminClientFactory: () => makeAdminClient(),
    },
    { email: "x@example.com", role: "platform_admin" },
  )
  assert.equal(result.ok, false)
  assert.match(result.error, /Platform Owner or Platform Admin/i)
})

test("addPlatformAdmin: Platform Admin cannot grant Platform Owner", async () => {
  const result = await addPlatformAdminWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_admin"] }),
      adminClientFactory: () => makeAdminClient(),
    },
    { targetUserId: "u2", role: "platform_owner" },
  )
  assert.equal(result.ok, false)
  assert.match(result.error, /Only a Platform Owner/i)
})

test("addPlatformAdmin: rejects self-target by id", async () => {
  const result = await addPlatformAdminWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_owner"] }),
      adminClientFactory: () => makeAdminClient(),
    },
    { targetUserId: "u1", role: "platform_admin" },
  )
  assert.equal(result.ok, false)
  assert.match(result.error, /your own platform membership/i)
})

test("suspendPlatformAdmin: rejects non-platform caller", async () => {
  const memberships = new Map([["u2", { user_id: "u2", role: "platform_admin", suspended_at: null }]])
  const result = await suspendPlatformAdminWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: [] }),
      adminClientFactory: () => makeAdminClient({ memberships }),
    },
    { targetUserId: "u2" },
  )
  assert.equal(result.ok, false)
})

test("suspendPlatformAdmin: blocks suspending the last active Platform Owner", async () => {
  const memberships = new Map([["u2", { user_id: "u2", role: "platform_owner", suspended_at: null }]])
  const result = await suspendPlatformAdminWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_owner"] }),
      adminClientFactory: () => makeAdminClient({ memberships, ownerCount: 1 }),
    },
    { targetUserId: "u2" },
  )
  assert.equal(result.ok, false)
  assert.match(result.error, /last remaining Platform Owner/i)
})

test("removePlatformAdmin: blocks removing the last active Platform Owner", async () => {
  const memberships = new Map([["u2", { user_id: "u2", role: "platform_owner", suspended_at: null }]])
  const result = await removePlatformAdminWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_owner"] }),
      adminClientFactory: () => makeAdminClient({ memberships, ownerCount: 1 }),
    },
    { targetUserId: "u2" },
  )
  assert.equal(result.ok, false)
  assert.match(result.error, /last remaining Platform Owner/i)
})

test("removePlatformAdmin: self-modification guard fires before delete", async () => {
  const memberships = new Map([["u1", { user_id: "u1", role: "platform_owner", suspended_at: null }]])
  const result = await removePlatformAdminWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_owner"] }),
      adminClientFactory: () => makeAdminClient({ memberships, ownerCount: 2 }),
    },
    { targetUserId: "u1" },
  )
  assert.equal(result.ok, false)
  assert.match(result.error, /your own platform membership/i)
})

test("reinstatePlatformAdmin: rejects non-platform caller", async () => {
  const memberships = new Map([
    ["u2", { user_id: "u2", role: "platform_admin", suspended_at: "2026-01-01T00:00:00Z" }],
  ])
  const result = await reinstatePlatformAdminWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: [] }),
      adminClientFactory: () => makeAdminClient({ memberships }),
    },
    { targetUserId: "u2" },
  )
  assert.equal(result.ok, false)
})

test("reinstatePlatformAdmin: success path clears suspended_at and logs", async () => {
  const memberships = new Map([
    ["u2", { user_id: "u2", role: "platform_admin", suspended_at: "2026-01-01T00:00:00Z" }],
  ])
  const logged = []
  const result = await reinstatePlatformAdminWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_admin"] }),
      adminClientFactory: () => makeAdminClient({ memberships }),
      logActivity: (params) => logged.push(params),
    },
    { targetUserId: "u2" },
  )
  assert.equal(result.ok, true)
  assert.equal(logged[0]?.action, "platform_admin_reinstated")
  assert.equal(logged[0]?.targetId, "u2")
})

test("addPlatformAdmin (existing user): logs and never includes a password", async () => {
  const memberships = new Map()
  const logged = []
  const result = await addPlatformAdminWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_owner"] }),
      adminClientFactory: () => makeAdminClient({ memberships }),
      logActivity: (params) => logged.push(params),
    },
    { targetUserId: "u2", role: "platform_admin" },
  )
  assert.equal(result.ok, true)
  assert.equal(logged[0]?.action, "platform_admin_added")
  // No password fields anywhere in the activity log payload.
  for (const entry of logged) {
    const blob = JSON.stringify(entry)
    assert.ok(!/password/i.test(blob), `unexpected password mention: ${blob}`)
  }
})
