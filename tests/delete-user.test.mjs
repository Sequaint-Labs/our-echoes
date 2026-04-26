import test from "node:test"
import assert from "node:assert/strict"

import {
  deleteUserWithDeps,
  previewUserDeletionWithDeps,
} from "../app/platform-admin/users/delete-user.mjs"

// ---------- Auth client mock ----------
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
              return Promise.resolve({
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
}

// ---------- Admin client mock ----------
//
// Supports:
//  - auth.admin.getUserById / deleteUser
//  - from("profiles") / from("platform_memberships") / from("site_memberships")
//    .select(...).eq(...).maybeSingle() | .is() (count) | resolves with data
//  - from("media"|"messages"|"comments").select(*, head: true).eq -> count
function makeAdminClient({
  authUsers = new Map(),
  profiles = new Map(),
  platformMembershipsByUser = new Map(),
  siteMembershipsByUser = new Map(),
  contentCounts = {},
  ownerCount = 0,
  deleteFails = false,
} = {}) {
  const log = { deletes: [] }

  function buildContentBuilder(table, byUser) {
    return {
      select(_cols, opts) {
        const head = opts?.head === true
        return {
          eq(_col, val) {
            const count = byUser.get(val) ?? 0
            if (head) {
              return Promise.resolve({ count, error: null })
            }
            return Promise.resolve({ data: [], error: null })
          },
        }
      },
    }
  }

  return {
    auth: {
      admin: {
        async getUserById(id) {
          const user = authUsers.get(id)
          return user ? { data: { user }, error: null } : { data: { user: null }, error: null }
        },
        async deleteUser(id) {
          if (deleteFails) return { error: { message: "boom" } }
          log.deletes.push(id)
          authUsers.delete(id)
          profiles.delete(id)
          return { error: null }
        },
      },
    },
    __log: log,
    from(table) {
      if (table === "profiles") {
        return {
          select() {
            return {
              eq(_col, val) {
                return {
                  maybeSingle() {
                    return Promise.resolve({
                      data: profiles.get(val) ?? null,
                      error: null,
                    })
                  },
                }
              },
            }
          },
        }
      }
      if (table === "platform_memberships") {
        return {
          select(_cols, opts) {
            const head = opts?.head === true
            return {
              eq(col, val) {
                if (head && col === "role") {
                  // count active owners
                  return {
                    is() {
                      return Promise.resolve({ count: ownerCount, error: null })
                    },
                  }
                }
                // .eq("user_id", id) -> rows
                const rows = platformMembershipsByUser.get(val) ?? []
                return Promise.resolve({ data: rows, error: null })
              },
            }
          },
        }
      }
      if (table === "site_memberships") {
        const map = new Map([
          ["user_id_count", siteMembershipsByUser],
        ])
        void map
        return {
          select(_cols, opts) {
            const head = opts?.head === true
            return {
              eq(_col, val) {
                if (head) {
                  return Promise.resolve({
                    count: siteMembershipsByUser.get(val) ?? 0,
                    error: null,
                  })
                }
                return Promise.resolve({ data: [], error: null })
              },
            }
          },
        }
      }
      if (table === "media") return buildContentBuilder("media", new Map(Object.entries(contentCounts.media ?? {})))
      if (table === "messages") return buildContentBuilder("messages", new Map(Object.entries(contentCounts.messages ?? {})))
      if (table === "comments") return buildContentBuilder("comments", new Map(Object.entries(contentCounts.comments ?? {})))
      throw new Error(`unexpected admin table ${table}`)
    },
  }
}

// ---------- Tests ----------

test("previewUserDeletion: rejects unauthenticated", async () => {
  const r = await previewUserDeletionWithDeps(
    {
      authClient: makeAuthClient({ userId: null }),
      adminClientFactory: () => makeAdminClient(),
    },
    { targetUserId: "u2" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /signed in/i)
})

test("previewUserDeletion: rejects callers without platform role", async () => {
  const r = await previewUserDeletionWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: [] }),
      adminClientFactory: () => makeAdminClient(),
    },
    { targetUserId: "u2" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /Platform Owner or Platform Admin/i)
})

test("previewUserDeletion: returns counts for valid target", async () => {
  const target = { id: "u2", email: "test@example.com" }
  const admin = makeAdminClient({
    authUsers: new Map([["u2", target]]),
    profiles: new Map([["u2", { id: "u2", email: "test@example.com", full_name: "Test" }]]),
    platformMembershipsByUser: new Map([["u2", []]]),
    siteMembershipsByUser: new Map([["u2", 3]]),
    contentCounts: {
      media: { u2: 5 },
      messages: { u2: 2 },
      comments: { u2: 7 },
    },
  })
  const r = await previewUserDeletionWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_owner"] }),
      adminClientFactory: () => admin,
    },
    { targetUserId: "u2" },
  )
  assert.equal(r.ok, true)
  assert.equal(r.target.email, "test@example.com")
  assert.equal(r.target.counts.siteMemberships, 3)
  assert.equal(r.target.counts.media, 5)
  assert.equal(r.target.counts.messages, 2)
  assert.equal(r.target.counts.comments, 7)
})

test("deleteUser: rejects self-target", async () => {
  const target = { id: "u1", email: "self@example.com" }
  const admin = makeAdminClient({
    authUsers: new Map([["u1", target]]),
    profiles: new Map([["u1", { id: "u1", email: "self@example.com" }]]),
    siteMembershipsByUser: new Map([["u1", 0]]),
  })
  const r = await deleteUserWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_owner"] }),
      adminClientFactory: () => admin,
    },
    { targetUserId: "u1", confirmEmail: "self@example.com" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /cannot delete your own/i)
})

test("deleteUser: blocks deleting last active Platform Owner", async () => {
  const target = { id: "u2", email: "owner@example.com" }
  const admin = makeAdminClient({
    authUsers: new Map([["u2", target]]),
    profiles: new Map([["u2", { id: "u2", email: "owner@example.com" }]]),
    platformMembershipsByUser: new Map([
      ["u2", [{ role: "platform_owner", suspended_at: null }]],
    ]),
    ownerCount: 1,
    siteMembershipsByUser: new Map([["u2", 0]]),
  })
  const r = await deleteUserWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_owner"] }),
      adminClientFactory: () => admin,
    },
    { targetUserId: "u2", confirmEmail: "owner@example.com" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /last remaining active Platform Owner/i)
})

test("deleteUser: Platform Admin cannot delete a Platform Owner", async () => {
  const target = { id: "u2", email: "owner@example.com" }
  const admin = makeAdminClient({
    authUsers: new Map([["u2", target]]),
    profiles: new Map([["u2", { id: "u2", email: "owner@example.com" }]]),
    platformMembershipsByUser: new Map([
      ["u2", [{ role: "platform_owner", suspended_at: null }]],
    ]),
    ownerCount: 5,
    siteMembershipsByUser: new Map([["u2", 0]]),
  })
  const r = await deleteUserWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_admin"] }),
      adminClientFactory: () => admin,
    },
    { targetUserId: "u2", confirmEmail: "owner@example.com" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /Only a Platform Owner/i)
})

test("deleteUser: Platform Admin cannot delete another Platform Admin", async () => {
  const target = { id: "u2", email: "peer@example.com" }
  const admin = makeAdminClient({
    authUsers: new Map([["u2", target]]),
    profiles: new Map([["u2", { id: "u2", email: "peer@example.com" }]]),
    platformMembershipsByUser: new Map([
      ["u2", [{ role: "platform_admin", suspended_at: null }]],
    ]),
    siteMembershipsByUser: new Map([["u2", 0]]),
  })
  const r = await deleteUserWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_admin"] }),
      adminClientFactory: () => admin,
    },
    { targetUserId: "u2", confirmEmail: "peer@example.com" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /Only a Platform Owner can delete another Platform Admin/i)
})

test("deleteUser: rejects mismatched email confirmation", async () => {
  const target = { id: "u2", email: "real@example.com" }
  const admin = makeAdminClient({
    authUsers: new Map([["u2", target]]),
    profiles: new Map([["u2", { id: "u2", email: "real@example.com" }]]),
    platformMembershipsByUser: new Map([["u2", []]]),
    siteMembershipsByUser: new Map([["u2", 0]]),
  })
  const r = await deleteUserWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_owner"] }),
      adminClientFactory: () => admin,
    },
    { targetUserId: "u2", confirmEmail: "wrong@example.com" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /Email confirmation/i)
})

test("deleteUser: success path deletes auth user, logs counts, documents content preservation", async () => {
  const target = { id: "u2", email: "test@example.com" }
  const admin = makeAdminClient({
    authUsers: new Map([["u2", target]]),
    profiles: new Map([["u2", { id: "u2", email: "test@example.com" }]]),
    platformMembershipsByUser: new Map([["u2", []]]),
    siteMembershipsByUser: new Map([["u2", 2]]),
    contentCounts: {
      media: { u2: 4 },
      messages: { u2: 1 },
      comments: { u2: 9 },
    },
  })
  const logged = []
  const r = await deleteUserWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_owner"] }),
      adminClientFactory: () => admin,
      logActivity: (p) => logged.push(p),
    },
    { targetUserId: "u2", confirmEmail: "test@example.com" },
  )
  assert.equal(r.ok, true)
  assert.deepEqual(admin.__log.deletes, ["u2"])
  assert.equal(logged[0]?.action, "user_deleted")
  assert.equal(logged[0]?.details?.targetEmail, "test@example.com")
  assert.equal(logged[0]?.details?.counts?.media, 4)
  assert.equal(logged[0]?.details?.counts?.messages, 1)
  assert.equal(logged[0]?.details?.counts?.comments, 9)
  assert.deepEqual(
    logged[0]?.details?.contentPreservation?.preservedSetNull,
    ["media", "messages", "comments"],
  )
  assert.ok(
    logged[0]?.details?.contentPreservation?.cascaded?.includes("site_memberships"),
  )
})

test("deleteUser: rejects unauthenticated", async () => {
  const r = await deleteUserWithDeps(
    {
      authClient: makeAuthClient({ userId: null }),
      adminClientFactory: () => makeAdminClient(),
    },
    { targetUserId: "u2", confirmEmail: "x@example.com" },
  )
  assert.equal(r.ok, false)
})

test("deleteUser: surfaces supabase delete error", async () => {
  const target = { id: "u2", email: "test@example.com" }
  const admin = makeAdminClient({
    authUsers: new Map([["u2", target]]),
    profiles: new Map([["u2", { id: "u2", email: "test@example.com" }]]),
    platformMembershipsByUser: new Map([["u2", []]]),
    siteMembershipsByUser: new Map([["u2", 0]]),
    deleteFails: true,
  })
  const r = await deleteUserWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_owner"] }),
      adminClientFactory: () => admin,
    },
    { targetUserId: "u2", confirmEmail: "test@example.com" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /boom/)
})
