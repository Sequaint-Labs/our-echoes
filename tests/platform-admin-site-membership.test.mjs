// Journey-style coverage for the unified "Manage Admins" screen
// (`/platform-admin/admins`). The screen wraps the platform-side
// `site-membership-lifecycle.mjs` helpers in `app/platform-admin/admins/
// actions.ts`. Per-helper unit coverage lives in
// `tests/site-membership-lifecycle.test.mjs`; here we exercise the
// happy-path platform-admin flow end-to-end (add → change → remove) plus
// authz, idempotency and last-owner invariants in one file so it is
// obvious what the new screen relies on.

import test from "node:test"
import assert from "node:assert/strict"

import {
  addSiteMemberWithDeps,
  changeSiteMemberRoleWithDeps,
  removeSiteMemberWithDeps,
} from "../app/platform-admin/sites/site-membership-lifecycle.mjs"

function makeAuthClient({ userId, roles = [], suspended = false }) {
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
                data: roles.map((r) => ({ role: r, suspended_at: suspended ? new Date().toISOString() : null })),
                error: null,
              })
            },
          }
        },
      }
    },
  }
}

function makeAdmin(world) {
  const calls = (world.calls = world.calls ?? [])
  const sites = world.sites ?? new Map()
  const members = world.members ?? (world.members = [])
  const authUsers = world.authUsers ?? new Map()
  const profiles = world.profiles ?? (world.profiles = [])

  return {
    auth: {
      admin: {
        async listUsers() {
          return { data: { users: Array.from(authUsers.values()) }, error: null }
        },
        async createUser({ email, password }) {
          calls.push({ op: "createUser", email, password })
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
            profiles.push(row)
            return Promise.resolve({ error: null })
          },
        }
      }
      if (table === "site_memberships") {
        return {
          select(_cols, opts) {
            const head = opts?.head === true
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
  }
}

function world({ siteId = "s1", members = [], authUsers = [] } = {}) {
  return {
    sites: new Map([[siteId, { id: siteId, slug: "alice", name: "Alice" }]]),
    members,
    authUsers: new Map(authUsers.map((u) => [u.email.toLowerCase(), u])),
    profiles: [],
    calls: [],
  }
}

const platformAdminCaller = (id = "platform-admin-1") => ({ userId: id, roles: ["platform_admin"] })

test("manage-admins journey: platform admin adds, changes role, then removes a user", async () => {
  const w = world({
    // Pre-existing memorial admin so the journey can demote target without
    // tripping the last-admin protection.
    members: [{ site_id: "s1", user_id: "u-keeper", role: "memorial_admin" }],
    authUsers: [{ id: "u-target", email: "target@example.com" }],
  })
  const logs = []
  const deps = {
    authClient: makeAuthClient(platformAdminCaller()),
    adminClientFactory: () => makeAdmin(w),
    logActivity: (p) => logs.push(p),
  }

  const add = await addSiteMemberWithDeps(deps, {
    siteId: "s1",
    email: "target@example.com",
    role: "memorial_admin",
  })
  assert.equal(add.ok, true)
  const findTarget = () => w.members.find((m) => m.user_id === "u-target")
  assert.equal(findTarget().role, "memorial_admin")

  const change = await changeSiteMemberRoleWithDeps(deps, {
    siteId: "s1",
    targetUserId: "u-target",
    role: "contributor",
  })
  assert.equal(change.ok, true)
  assert.equal(change.previousRole, "memorial_admin")
  assert.equal(findTarget().role, "contributor")

  const remove = await removeSiteMemberWithDeps(deps, {
    siteId: "s1",
    targetUserId: "u-target",
  })
  assert.equal(remove.ok, true)
  assert.equal(remove.removedRole, "contributor")
  assert.equal(w.members.length, 1)
  assert.equal(w.members[0].user_id, "u-keeper")

  const actions = logs.map((l) => l.action)
  assert.deepEqual(actions, [
    "memorial_member_added",
    "memorial_member_role_changed",
    "memorial_member_removed",
  ])
  for (const log of logs) {
    assert.equal(log.details.initiatedBy, "platform")
  }
})

test("authz: caller without platform role is rejected", async () => {
  const w = world()
  const r = await addSiteMemberWithDeps(
    {
      authClient: makeAuthClient({ userId: "stranger", roles: [] }),
      adminClientFactory: () => makeAdmin(w),
    },
    { siteId: "s1", email: "x@example.com", role: "contributor" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /Platform Owner or Platform Admin/i)
})

test("authz: suspended platform admin is rejected", async () => {
  const w = world()
  const r = await addSiteMemberWithDeps(
    {
      authClient: makeAuthClient({ userId: "p1", roles: ["platform_admin"], suspended: true }),
      adminClientFactory: () => makeAdmin(w),
    },
    { siteId: "s1", email: "x@example.com", role: "contributor" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /Platform Owner or Platform Admin/i)
})

test("idempotency: re-adding existing membership with same role returns alreadyMember without re-logging", async () => {
  const w = world({
    authUsers: [{ id: "u9", email: "bob@example.com" }],
    members: [{ site_id: "s1", user_id: "u9", role: "memorial_admin" }],
  })
  const logs = []
  const r = await addSiteMemberWithDeps(
    {
      authClient: makeAuthClient(platformAdminCaller()),
      adminClientFactory: () => makeAdmin(w),
      logActivity: (p) => logs.push(p),
    },
    { siteId: "s1", email: "bob@example.com", role: "memorial_admin" },
  )
  assert.equal(r.ok, true)
  assert.equal(r.alreadyMember, true)
  assert.equal(w.members.length, 1)
  assert.equal(logs.length, 0)
})

test("invariant: cannot demote a Memorial Admin on the only-admin site", async () => {
  const w = world({
    members: [{ site_id: "s1", user_id: "u-only", role: "memorial_admin" }],
  })
  const r = await changeSiteMemberRoleWithDeps(
    {
      authClient: makeAuthClient(platformAdminCaller()),
      adminClientFactory: () => makeAdmin(w),
    },
    { siteId: "s1", targetUserId: "u-only", role: "contributor" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /last remaining Memorial Admin/i)
  assert.equal(w.members[0].role, "memorial_admin")
})

test("invariant: cannot remove the only Memorial Admin of a site", async () => {
  const w = world({
    members: [{ site_id: "s1", user_id: "u-only", role: "memorial_admin" }],
  })
  const r = await removeSiteMemberWithDeps(
    {
      authClient: makeAuthClient(platformAdminCaller()),
      adminClientFactory: () => makeAdmin(w),
    },
    { siteId: "s1", targetUserId: "u-only" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /last remaining Memorial Admin/i)
})
