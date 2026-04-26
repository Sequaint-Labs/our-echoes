import test from "node:test"
import assert from "node:assert/strict"

import { updatePlatformUserNameWithDeps } from "../app/platform-admin/users/update-user-name.mjs"

// Auth client mock: returns the active platform roles for the caller.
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
                    data: roles.map((r) => ({ role: r, suspended_at: null })),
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

// Admin client mock backed by a simple Map of profiles plus an auth-user
// directory. Records every call to from(...).upsert(...) for assertions.
function makeAdminClient({ profiles = new Map(), authUsers = new Map() } = {}) {
  const upserts = []
  return {
    auth: {
      admin: {
        async getUserById(id) {
          const u = authUsers.get(id)
          if (!u) return { data: { user: null }, error: { message: "not found" } }
          return { data: { user: u }, error: null }
        },
      },
    },
    from(table) {
      assert.equal(table, "profiles")
      return {
        select() {
          return {
            eq(_col, val) {
              return {
                async maybeSingle() {
                  const p = profiles.get(val) ?? null
                  return { data: p, error: null }
                },
              }
            },
          }
        },
        upsert(payload) {
          upserts.push(payload)
          profiles.set(payload.id, {
            ...(profiles.get(payload.id) ?? {}),
            ...payload,
          })
          return {
            then(resolve) {
              resolve({ error: null })
            },
          }
        },
      }
    },
    __upserts: upserts,
    __profiles: profiles,
  }
}

test("updatePlatformUserName: happy path updates profile and logs", async () => {
  const profiles = new Map([
    ["u2", { id: "u2", full_name: "Old Name", email: "u2@example.com" }],
  ])
  const authUsers = new Map([["u2", { id: "u2", email: "u2@example.com" }]])
  const logged = []
  const admin = makeAdminClient({ profiles, authUsers })
  const result = await updatePlatformUserNameWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_admin"] }),
      adminClientFactory: () => admin,
      logActivity: (params) => logged.push(params),
    },
    { targetUserId: "u2", fullName: "New Name" },
  )
  assert.equal(result.ok, true)
  assert.equal(result.fullName, "New Name")
  assert.equal(admin.__upserts.length, 1)
  assert.equal(admin.__upserts[0].full_name, "New Name")
  // profiles.email is NOT NULL; PostgREST upsert is INSERT...ON CONFLICT, so
  // the payload must always carry email (from the existing profile or auth
  // user) or PG raises a not-null violation that the silent-error path used
  // to swallow.
  assert.equal(admin.__upserts[0].email, "u2@example.com")
  assert.equal(logged.length, 1)
  assert.equal(logged[0].action, "platform_user_name_updated")
  assert.equal(logged[0].details.oldName, "Old Name")
  assert.equal(logged[0].details.newName, "New Name")
})

test("updatePlatformUserName: real upsert errors (e.g. NOT NULL) are surfaced, not swallowed", async () => {
  // Simulate the original production failure: PG returns a not-null violation
  // whose message mentions `relation "profiles"`. Earlier the helper
  // matched on the relation name and silently treated this as "table
  // missing", returning ok: true while the write actually failed.
  const profiles = new Map([
    ["u2", { id: "u2", full_name: "Old Name", email: "u2@example.com" }],
  ])
  const authUsers = new Map([["u2", { id: "u2", email: "u2@example.com" }]])
  const admin = {
    auth: {
      admin: {
        async getUserById(id) {
          const u = authUsers.get(id)
          return u ? { data: { user: u }, error: null } : { data: { user: null }, error: { message: "x" } }
        },
      },
    },
    from() {
      return {
        select() {
          return {
            eq() {
              return {
                async maybeSingle() {
                  return { data: profiles.get("u2"), error: null }
                },
              }
            },
          }
        },
        upsert() {
          return {
            then(resolve) {
              resolve({
                error: {
                  code: "23502",
                  message:
                    'null value in column "email" of relation "profiles" violates not-null constraint',
                },
              })
            },
          }
        },
      }
    },
  }
  const result = await updatePlatformUserNameWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_admin"] }),
      adminClientFactory: () => admin,
    },
    { targetUserId: "u2", fullName: "New Name" },
  )
  assert.equal(result.ok, false, "must NOT silently succeed when DB rejects the write")
  assert.match(result.error, /not-null constraint/i)
})

test("updatePlatformUserName: inserts profile row if missing", async () => {
  const profiles = new Map()
  const authUsers = new Map([["u2", { id: "u2", email: "u2@example.com" }]])
  const admin = makeAdminClient({ profiles, authUsers })
  const result = await updatePlatformUserNameWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_owner"] }),
      adminClientFactory: () => admin,
    },
    { targetUserId: "u2", fullName: "Brand New" },
  )
  assert.equal(result.ok, true)
  assert.equal(admin.__upserts.length, 1)
  assert.equal(admin.__upserts[0].id, "u2")
  assert.equal(admin.__upserts[0].full_name, "Brand New")
  // backfill email from auth user when no profile pre-existed
  assert.equal(admin.__upserts[0].email, "u2@example.com")
})

test("updatePlatformUserName: rejects empty/whitespace names", async () => {
  const authUsers = new Map([["u2", { id: "u2", email: "u2@example.com" }]])
  const admin = makeAdminClient({ authUsers })
  for (const name of ["", "   ", "\t\n"]) {
    const result = await updatePlatformUserNameWithDeps(
      {
        authClient: makeAuthClient({ userId: "u1", roles: ["platform_admin"] }),
        adminClientFactory: () => admin,
      },
      { targetUserId: "u2", fullName: name },
    )
    assert.equal(result.ok, false, `expected rejection for ${JSON.stringify(name)}`)
    assert.match(result.error, /required/i)
  }
})

test("updatePlatformUserName: rejects names longer than 120 chars", async () => {
  const authUsers = new Map([["u2", { id: "u2", email: "u2@example.com" }]])
  const admin = makeAdminClient({ authUsers })
  const result = await updatePlatformUserNameWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_admin"] }),
      adminClientFactory: () => admin,
    },
    { targetUserId: "u2", fullName: "x".repeat(121) },
  )
  assert.equal(result.ok, false)
  assert.match(result.error, /120/)
})

test("updatePlatformUserName: rejects unauthenticated caller", async () => {
  const result = await updatePlatformUserNameWithDeps(
    {
      authClient: makeAuthClient({ userId: null }),
      adminClientFactory: () => makeAdminClient(),
    },
    { targetUserId: "u2", fullName: "Whatever" },
  )
  assert.equal(result.ok, false)
  assert.match(result.error, /signed in/i)
})

test("updatePlatformUserName: rejects callers without platform role", async () => {
  const result = await updatePlatformUserNameWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: [] }),
      adminClientFactory: () => makeAdminClient(),
    },
    { targetUserId: "u2", fullName: "Whatever" },
  )
  assert.equal(result.ok, false)
  assert.match(result.error, /Platform Owner or Platform Admin/i)
})

test("updatePlatformUserName: rejects missing target user", async () => {
  // No matching auth user → not_a_user.
  const admin = makeAdminClient({ authUsers: new Map() })
  const result = await updatePlatformUserNameWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_admin"] }),
      adminClientFactory: () => admin,
    },
    { targetUserId: "ghost", fullName: "Phantom" },
  )
  assert.equal(result.ok, false)
  assert.match(result.error, /does not exist/i)
})

test("updatePlatformUserName: idempotent no-op when name is unchanged", async () => {
  const profiles = new Map([
    ["u2", { id: "u2", full_name: "Same Name", email: "u2@example.com" }],
  ])
  const authUsers = new Map([["u2", { id: "u2", email: "u2@example.com" }]])
  const logged = []
  const admin = makeAdminClient({ profiles, authUsers })
  const result = await updatePlatformUserNameWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_admin"] }),
      adminClientFactory: () => admin,
      logActivity: (params) => logged.push(params),
    },
    { targetUserId: "u2", fullName: "  Same Name  " },
  )
  assert.equal(result.ok, true)
  assert.equal(result.unchanged, true)
  assert.equal(admin.__upserts.length, 0, "should not write when unchanged")
  assert.equal(logged.length, 0, "should not log when unchanged")
})

test("updatePlatformUserName: missing target id is rejected", async () => {
  const result = await updatePlatformUserNameWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_admin"] }),
      adminClientFactory: () => makeAdminClient(),
    },
    { targetUserId: "   ", fullName: "Whoever" },
  )
  assert.equal(result.ok, false)
  assert.match(result.error, /target user id/i)
})
