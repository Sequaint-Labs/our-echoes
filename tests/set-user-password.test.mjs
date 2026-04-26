import test from "node:test"
import assert from "node:assert/strict"
import { setUserPasswordWithDeps } from "../app/platform-admin/users/set-user-password.mjs"

function makeAuthClient({ userId, platformRoles, profileIsAdmin = false }) {
  return {
    auth: {
      getUser() {
        return Promise.resolve({
          data: { user: userId ? { id: userId } : null },
          error: null,
        })
      },
    },
    from(table) {
      return {
        select() {
          return {
            eq(column, value) {
              if (table === "platform_memberships" && column === "user_id") {
                assert.equal(value, userId)
                return Promise.resolve({
                  data: platformRoles.map((role) => ({ role })),
                  error: null,
                })
              }
              if (table === "profiles" && column === "id") {
                assert.equal(value, userId)
                return {
                  maybeSingle() {
                    return Promise.resolve({
                      data: { is_admin: profileIsAdmin },
                      error: null,
                    })
                  },
                }
              }
              throw new Error(`Unexpected query: ${table}.${column}`)
            },
          }
        },
      }
    },
  }
}

function makeAdminClient(updateImpl) {
  return {
    auth: {
      admin: {
        updateUserById:
          updateImpl
            ?? (() => {
              throw new Error("updateUserById should not be called when authorization fails")
            }),
      },
    },
  }
}

test("rejects unauthenticated callers", async () => {
  const authClient = makeAuthClient({ userId: null, platformRoles: [] })
  const result = await setUserPasswordWithDeps(
    {
      authClient,
      adminClientFactory: () => makeAdminClient(),
    },
    "target-user",
    "newpassword123",
  )
  assert.equal(result.ok, false)
  assert.match(result.error, /signed in/i)
})

test("rejects callers without Platform Owner/Admin role", async () => {
  const authClient = makeAuthClient({
    userId: "non-platform-user",
    platformRoles: [],
    profileIsAdmin: false,
  })

  let updateCalled = false
  const result = await setUserPasswordWithDeps(
    {
      authClient,
      adminClientFactory: () =>
        makeAdminClient(async () => {
          updateCalled = true
          return { data: null, error: null }
        }),
    },
    "target-user",
    "newpassword123",
  )

  assert.equal(result.ok, false)
  assert.match(result.error, /Platform Owner or Platform Admin/)
  assert.equal(updateCalled, false, "updateUserById must not be invoked when forbidden")
})

test("refuses to set caller's own password", async () => {
  const authClient = makeAuthClient({
    userId: "same-user",
    platformRoles: ["platform_admin"],
  })
  const result = await setUserPasswordWithDeps(
    { authClient, adminClientFactory: () => makeAdminClient() },
    "same-user",
    "newpassword123",
  )
  assert.equal(result.ok, false)
  assert.match(result.error, /update-password/)
})

test("rejects weak passwords", async () => {
  const authClient = makeAuthClient({
    userId: "platform-admin",
    platformRoles: ["platform_admin"],
  })
  const result = await setUserPasswordWithDeps(
    { authClient, adminClientFactory: () => makeAdminClient() },
    "target-user",
    "short",
  )
  assert.equal(result.ok, false)
  assert.match(result.error, /at least 8/)
})

test("succeeds for Platform Admin and never includes password in activity log", async () => {
  const authClient = makeAuthClient({
    userId: "platform-admin",
    platformRoles: ["platform_admin"],
  })

  let updateArgs = null
  let logArgs = null

  const result = await setUserPasswordWithDeps(
    {
      authClient,
      adminClientFactory: () =>
        makeAdminClient(async (id, attrs) => {
          updateArgs = { id, attrs }
          return { data: { user: { id } }, error: null }
        }),
      logActivity: async (params) => {
        logArgs = params
      },
    },
    "target-user",
    "ourheroes12345",
  )

  assert.equal(result.ok, true)
  assert.deepEqual(updateArgs, {
    id: "target-user",
    attrs: { password: "ourheroes12345" },
  })
  assert.ok(logArgs, "activity log should have been called")
  assert.equal(logArgs.action, "platform_admin_password_set")
  assert.equal(logArgs.targetId, "target-user")
  const serialized = JSON.stringify(logArgs)
  assert.ok(
    !serialized.includes("ourheroes12345"),
    "plaintext password must never appear in activity log payload",
  )
})
