import test from "node:test"
import assert from "node:assert/strict"

import {
  addSiteMemberWithDeps,
  changeSiteMemberRoleWithDeps,
  removeSiteMemberWithDeps,
  transferSiteOwnershipWithDeps,
} from "../app/platform-admin/sites/site-membership-lifecycle.mjs"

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
                data: roles.map((r) => ({ role: r, suspended_at: null })),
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
// World contains:
//   sites: Map<siteId, { id, slug, name }>
//   members: Array<{ site_id, user_id, role, granted_by? }>
//   authUsers: Map<email-lower, { id, email }>
//   profiles: Array<{ id, email }>
//
// Tracks calls in `world.calls` for assertions.
function makeAdmin(world) {
  const calls = (world.calls = world.calls ?? [])
  const sites = world.sites ?? new Map()
  const members = world.members ?? (world.members = [])
  const authUsers = world.authUsers ?? new Map()
  const profiles = world.profiles ?? (world.profiles = [])

  function findMember(siteId, userId) {
    return members.find((m) => m.site_id === siteId && m.user_id === userId)
  }
  function ownerCount(siteId) {
    return members.filter((m) => m.site_id === siteId && m.role === "memorial_owner").length
  }

  return {
    auth: {
      admin: {
        async listUsers() {
          return {
            data: { users: Array.from(authUsers.values()) },
            error: null,
          }
        },
        async createUser({ email, password }) {
          calls.push({ op: "createUser", email, password })
          if (world.createUserFails) {
            return { data: null, error: { message: "create-failed" } }
          }
          const id = world.nextUserId ?? `new-${authUsers.size + 1}`
          world.nextUserId = null
          const user = { id, email }
          authUsers.set(email.toLowerCase(), user)
          return { data: { user }, error: null }
        },
      },
    },
    from(table) {
      if (table === "sites") {
        return {
          select() {
            return {
              eq(_col, val) {
                return {
                  maybeSingle() {
                    return Promise.resolve({ data: sites.get(val) ?? null, error: null })
                  },
                }
              },
            }
          },
        }
      }

      if (table === "profiles") {
        return {
          upsert(row) {
            calls.push({ op: "profile-upsert", row })
            profiles.push(row)
            return Promise.resolve({ error: null })
          },
        }
      }

      if (table === "site_memberships") {
        // Different builders for select / update / insert / delete
        return {
          select(cols, opts) {
            const head = opts?.head === true
            // Chainable .eq().eq()... ; terminal .maybeSingle() OR awaited.
            const filter = {}
            const builder = {
              eq(col, val) {
                filter[col] = val
                return builder
              },
              maybeSingle() {
                const row = members.find((m) =>
                  Object.entries(filter).every(([k, v]) => m[k] === v),
                )
                return Promise.resolve({ data: row ? { ...row } : null, error: null })
              },
              then(resolve, reject) {
                if (head) {
                  const count = members.filter((m) =>
                    Object.entries(filter).every(([k, v]) => m[k] === v),
                  ).length
                  return Promise.resolve({ count, error: null }).then(resolve, reject)
                }
                const data = members.filter((m) =>
                  Object.entries(filter).every(([k, v]) => m[k] === v),
                )
                return Promise.resolve({ data, error: null }).then(resolve, reject)
              },
            }
            void cols
            return builder
          },
          insert(row) {
            calls.push({ op: "insert", row })
            members.push(row)
            return Promise.resolve({ error: null })
          },
          update(patch) {
            const filter = {}
            const builder = {
              eq(col, val) {
                filter[col] = val
                return builder
              },
              then(resolve, reject) {
                const matches = members.filter((m) =>
                  Object.entries(filter).every(([k, v]) => m[k] === v),
                )
                for (const m of matches) Object.assign(m, patch)
                calls.push({ op: "update", filter, patch })
                return Promise.resolve({ error: null }).then(resolve, reject)
              },
            }
            return builder
          },
          delete() {
            const filter = {}
            const builder = {
              eq(col, val) {
                filter[col] = val
                return builder
              },
              then(resolve, reject) {
                for (let i = members.length - 1; i >= 0; i--) {
                  const m = members[i]
                  if (Object.entries(filter).every(([k, v]) => m[k] === v)) {
                    members.splice(i, 1)
                  }
                }
                calls.push({ op: "delete", filter })
                return Promise.resolve({ error: null }).then(resolve, reject)
              },
            }
            return builder
          },
        }
      }

      throw new Error(`unexpected admin table ${table}`)
    },
    __ownerCount: ownerCount,
    __findMember: findMember,
  }
}

function siteWorld({ siteId = "s1", members = [], authUsers = [] } = {}) {
  return {
    sites: new Map([[siteId, { id: siteId, slug: "alice", name: "Alice" }]]),
    members,
    authUsers: new Map(authUsers.map((u) => [u.email.toLowerCase(), u])),
    profiles: [],
    calls: [],
  }
}

const platformOwner = (id = "caller-1") => ({ userId: id, roles: ["platform_owner"] })

// ---------- Tests ----------

test("authz: rejects non-platform caller", async () => {
  const world = siteWorld()
  const r = await addSiteMemberWithDeps(
    {
      authClient: makeAuthClient({ userId: "x", roles: [] }),
      adminClientFactory: () => makeAdmin(world),
    },
    { siteId: "s1", email: "new@example.com", role: "memorial_admin" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /Platform Owner or Platform Admin/i)
})

test("addSiteMember: with existing user, inserts membership and logs added", async () => {
  const world = siteWorld({
    authUsers: [{ id: "u9", email: "bob@example.com" }],
  })
  const logs = []
  const r = await addSiteMemberWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(world),
      logActivity: (p) => logs.push(p),
    },
    { siteId: "s1", email: "BOB@example.com", role: "memorial_admin" },
  )
  assert.equal(r.ok, true)
  assert.equal(r.targetUserId, "u9")
  assert.equal(r.createdTempPassword, null)
  assert.equal(world.members.length, 1)
  assert.equal(world.members[0].role, "memorial_admin")
  assert.equal(logs[0].action, "memorial_member_added")
  assert.equal(logs[0].details.role, "memorial_admin")
  assert.equal(logs[0].details.targetUserId, "u9")
})

test("addSiteMember: creates new user with temp password if email unknown", async () => {
  const world = siteWorld()
  world.nextUserId = "u-new"
  const logs = []
  const r = await addSiteMemberWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(world),
      generateTempPassword: () => "TempPass-1234",
      logActivity: (p) => logs.push(p),
    },
    { siteId: "s1", email: "fresh@example.com", role: "contributor" },
  )
  assert.equal(r.ok, true)
  assert.equal(r.targetUserId, "u-new")
  assert.equal(r.createdTempPassword, "TempPass-1234")
  // user creation, profile upsert, and insert should all have been recorded
  const ops = world.calls.map((c) => c.op)
  assert.ok(ops.includes("createUser"))
  assert.ok(ops.includes("profile-upsert"))
  assert.ok(ops.includes("insert"))
  assert.equal(logs[0].action, "memorial_member_added")
})

test("addSiteMember: idempotent when same role already present", async () => {
  const world = siteWorld({
    authUsers: [{ id: "u9", email: "bob@example.com" }],
    members: [{ site_id: "s1", user_id: "u9", role: "memorial_admin" }],
  })
  const r = await addSiteMemberWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(world),
    },
    { siteId: "s1", email: "bob@example.com", role: "memorial_admin" },
  )
  assert.equal(r.ok, true)
  assert.equal(r.alreadyMember, true)
  assert.equal(world.members.length, 1)
})

test("addSiteMember: existing member with different role triggers role-change log", async () => {
  const world = siteWorld({
    authUsers: [{ id: "u9", email: "bob@example.com" }],
    members: [{ site_id: "s1", user_id: "u9", role: "contributor" }],
  })
  const logs = []
  const r = await addSiteMemberWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(world),
      logActivity: (p) => logs.push(p),
    },
    { siteId: "s1", email: "bob@example.com", role: "memorial_admin" },
  )
  assert.equal(r.ok, true)
  assert.equal(r.previousRole, "contributor")
  assert.equal(world.members[0].role, "memorial_admin")
  assert.equal(logs[0].action, "memorial_member_role_changed")
  assert.equal(logs[0].details.previousRole, "contributor")
  assert.equal(logs[0].details.newRole, "memorial_admin")
})

test("changeSiteMemberRole: blocks demoting the last Memorial Owner", async () => {
  const world = siteWorld({
    members: [{ site_id: "s1", user_id: "u9", role: "memorial_owner" }],
  })
  const r = await changeSiteMemberRoleWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(world),
    },
    { siteId: "s1", targetUserId: "u9", role: "memorial_admin" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /last remaining Memorial Owner/i)
  assert.equal(world.members[0].role, "memorial_owner")
})

test("removeSiteMember: blocks removing last Owner", async () => {
  const world = siteWorld({
    members: [{ site_id: "s1", user_id: "u9", role: "memorial_owner" }],
  })
  const r = await removeSiteMemberWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(world),
    },
    { siteId: "s1", targetUserId: "u9" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /last remaining Memorial Owner/i)
  assert.equal(world.members.length, 1)
})

test("removeSiteMember: removes a non-owner member and logs", async () => {
  const world = siteWorld({
    members: [
      { site_id: "s1", user_id: "u-own", role: "memorial_owner" },
      { site_id: "s1", user_id: "u-adm", role: "memorial_admin" },
    ],
  })
  const logs = []
  const r = await removeSiteMemberWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(world),
      logActivity: (p) => logs.push(p),
    },
    { siteId: "s1", targetUserId: "u-adm" },
  )
  assert.equal(r.ok, true)
  assert.equal(world.members.length, 1)
  assert.equal(world.members[0].user_id, "u-own")
  assert.equal(logs[0].action, "memorial_member_removed")
  assert.equal(logs[0].details.removedRole, "memorial_admin")
})

test("transferSiteOwnership: requires destination to already be Owner", async () => {
  const world = siteWorld({
    members: [
      { site_id: "s1", user_id: "u-old", role: "memorial_owner" },
      { site_id: "s1", user_id: "u-new", role: "memorial_admin" },
    ],
  })
  const r = await transferSiteOwnershipWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(world),
    },
    { siteId: "s1", fromUserId: "u-old", toUserId: "u-new" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /must already be a Memorial Owner/i)
})

test("transferSiteOwnership: demotes previous owner to memorial_admin and logs", async () => {
  const world = siteWorld({
    members: [
      { site_id: "s1", user_id: "u-old", role: "memorial_owner" },
      { site_id: "s1", user_id: "u-new", role: "memorial_owner" },
    ],
  })
  const logs = []
  const r = await transferSiteOwnershipWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(world),
      logActivity: (p) => logs.push(p),
    },
    { siteId: "s1", fromUserId: "u-old", toUserId: "u-new" },
  )
  assert.equal(r.ok, true)
  const oldRow = world.members.find((m) => m.user_id === "u-old")
  const newRow = world.members.find((m) => m.user_id === "u-new")
  assert.equal(oldRow.role, "memorial_admin")
  assert.equal(newRow.role, "memorial_owner")
  assert.equal(logs[0].action, "memorial_owner_transferred")
  assert.equal(logs[0].details.fromUserId, "u-old")
  assert.equal(logs[0].details.toUserId, "u-new")
})

test("transferSiteOwnership: rejects same source and destination", async () => {
  const world = siteWorld({
    members: [{ site_id: "s1", user_id: "u-x", role: "memorial_owner" }],
  })
  const r = await transferSiteOwnershipWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(world),
    },
    { siteId: "s1", fromUserId: "u-x", toUserId: "u-x" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /same/i)
})

test("addSiteMember: invalid email is rejected", async () => {
  const world = siteWorld()
  const r = await addSiteMemberWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(world),
    },
    { siteId: "s1", email: "not-an-email", role: "memorial_admin" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /valid email/i)
})

test("addSiteMember: invalid role is rejected", async () => {
  const world = siteWorld()
  const r = await addSiteMemberWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(world),
    },
    { siteId: "s1", email: "a@b.com", role: "platform_owner" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /memorial_owner.*memorial_admin.*contributor/i)
})
