import test from "node:test"
import assert from "node:assert/strict"

import { setSiteMemberUnmoderatedWithDeps } from "../app/admin/members/site-member-lifecycle.mjs"

// Same world-shaped mock as tests/site-member-family.test.mjs.
function makeAuthClient({ userId, platformRoles = [] }) {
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
                data: platformRoles.map((r) => ({ role: r, suspended_at: null })),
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
  const members = world.members ?? (world.members = [])

  return {
    auth: { admin: {} },
    from(table) {
      if (table === "site_memberships") {
        return {
          select() {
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
            members.push({ ...row })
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
                for (const m of members) {
                  if (Object.entries(filter).every(([k, v]) => m[k] === v)) {
                    Object.assign(m, patch)
                  }
                }
                calls.push({ op: "update", filter, patch })
                return Promise.resolve({ error: null }).then(resolve, reject)
              },
            }
            return builder
          },
        }
      }
      throw new Error(`unexpected table ${table}`)
    },
  }
}

function buildDeps({ caller = "admin-1", platformRoles = ["platform_owner"], world }) {
  const logs = []
  return {
    deps: {
      authClient: makeAuthClient({ userId: caller, platformRoles }),
      adminClientFactory: () => makeAdmin(world),
      logActivity: async (params) => {
        logs.push(params)
      },
    },
    logs,
  }
}

test("setUnmoderated: marks an existing contributor as unmoderated", async () => {
  const w = {
    members: [{ site_id: "s1", user_id: "u1", role: "contributor", is_unmoderated: false }],
  }
  const { deps, logs } = buildDeps({ world: w })
  const r = await setSiteMemberUnmoderatedWithDeps(deps, {
    siteId: "s1",
    targetUserId: "u1",
    isUnmoderated: true,
  })
  assert.equal(r.ok, true)
  assert.equal(r.isUnmoderated, true)
  assert.equal(r.role, "contributor")
  assert.equal(r.createdMembership, false)
  assert.equal(w.members[0].is_unmoderated, true)
  const setLog = logs.find((l) => l.action === "memorial_member_unmoderated_set")
  assert.ok(setLog, "logs memorial_member_unmoderated_set")
  assert.equal(setLog.details.isUnmoderated, true)
  assert.equal(setLog.details.createdMembership, false)
})

test("setUnmoderated: clears the flag without changing role", async () => {
  const w = {
    members: [
      { site_id: "s1", user_id: "u1", role: "memorial_admin", is_unmoderated: true },
    ],
  }
  const { deps, logs } = buildDeps({ world: w })
  const r = await setSiteMemberUnmoderatedWithDeps(deps, {
    siteId: "s1",
    targetUserId: "u1",
    isUnmoderated: false,
  })
  assert.equal(r.ok, true)
  assert.equal(r.isUnmoderated, false)
  assert.equal(r.role, "memorial_admin")
  assert.equal(w.members[0].is_unmoderated, false)
  assert.equal(w.members[0].role, "memorial_admin", "role unchanged")
  const setLog = logs.find((l) => l.action === "memorial_member_unmoderated_set")
  assert.ok(setLog)
  assert.equal(setLog.details.isUnmoderated, false)
})

test("setUnmoderated: visitor auto-creates contributor membership and marks unmoderated", async () => {
  const w = { members: [] }
  const { deps, logs } = buildDeps({ world: w })
  const r = await setSiteMemberUnmoderatedWithDeps(deps, {
    siteId: "s1",
    targetUserId: "visitor-1",
    isUnmoderated: true,
  })
  assert.equal(r.ok, true)
  assert.equal(r.isUnmoderated, true)
  assert.equal(r.role, "contributor")
  assert.equal(r.createdMembership, true)
  assert.equal(w.members.length, 1)
  assert.equal(w.members[0].role, "contributor")
  assert.equal(w.members[0].is_unmoderated, true)
  // Both an "added" and an "unmoderated_set" log should fire.
  assert.ok(logs.some((l) => l.action === "memorial_member_added"))
  const setLog = logs.find((l) => l.action === "memorial_member_unmoderated_set")
  assert.ok(setLog)
  assert.equal(setLog.details.createdMembership, true)
})

test("setUnmoderated: visitor + isUnmoderated=false is a no-op success", async () => {
  const w = { members: [] }
  const { deps, logs } = buildDeps({ world: w })
  const r = await setSiteMemberUnmoderatedWithDeps(deps, {
    siteId: "s1",
    targetUserId: "visitor-2",
    isUnmoderated: false,
  })
  assert.equal(r.ok, true)
  assert.equal(r.isUnmoderated, false)
  assert.equal(r.role, null)
  assert.equal(r.createdMembership, false)
  assert.equal(w.members.length, 0, "no membership inserted")
  assert.equal(logs.length, 0, "no logs written for no-op")
})

test("setUnmoderated: forbidden when caller has no managing role", async () => {
  const w = {
    members: [
      { site_id: "s1", user_id: "u1", role: "contributor", is_unmoderated: false },
      { site_id: "s1", user_id: "rando", role: "contributor", is_unmoderated: false },
    ],
  }
  const { deps } = buildDeps({ world: w, caller: "rando", platformRoles: [] })
  const r = await setSiteMemberUnmoderatedWithDeps(deps, {
    siteId: "s1",
    targetUserId: "u1",
    isUnmoderated: true,
  })
  assert.equal(r.ok, false)
  assert.match(r.error, /Memorial Admin|Platform Admin/i)
})

test("setUnmoderated: rejects missing siteId / targetUserId", async () => {
  const w = { members: [] }
  const { deps } = buildDeps({ world: w })
  const a = await setSiteMemberUnmoderatedWithDeps(deps, {
    siteId: "",
    targetUserId: "u1",
    isUnmoderated: true,
  })
  assert.equal(a.ok, false)
  const b = await setSiteMemberUnmoderatedWithDeps(deps, {
    siteId: "s1",
    targetUserId: "",
    isUnmoderated: true,
  })
  assert.equal(b.ok, false)
})

test("setUnmoderated: rejects unauthenticated caller", async () => {
  const w = { members: [] }
  const r = await setSiteMemberUnmoderatedWithDeps(
    {
      authClient: makeAuthClient({ userId: null }),
      adminClientFactory: () => makeAdmin(w),
      logActivity: async () => {},
    },
    { siteId: "s1", targetUserId: "u1", isUnmoderated: true },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /signed in/i)
})

test("setUnmoderated: activity log payload shape includes siteId and targetUserId", async () => {
  const w = {
    members: [
      { site_id: "s1", user_id: "u-target", role: "contributor", is_unmoderated: false },
    ],
  }
  const { deps, logs } = buildDeps({ world: w })
  await setSiteMemberUnmoderatedWithDeps(deps, {
    siteId: "s1",
    targetUserId: "u-target",
    isUnmoderated: true,
  })
  const setLog = logs.find((l) => l.action === "memorial_member_unmoderated_set")
  assert.ok(setLog)
  assert.equal(setLog.targetType, "profile")
  assert.equal(setLog.targetId, "u-target")
  assert.equal(setLog.siteId, "s1")
  assert.equal(setLog.details.targetUserId, "u-target")
  assert.equal(setLog.details.siteId, "s1")
  assert.equal(typeof setLog.details.actorUserId, "string")
})
