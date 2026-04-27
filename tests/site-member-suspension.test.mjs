import test from "node:test"
import assert from "node:assert/strict"

import {
  reinstateSiteMemberWithDeps,
  suspendSiteMemberWithDeps,
} from "../app/admin/members/site-member-lifecycle.mjs"

// Same in-memory shape used by site-member-family.test.mjs.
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

function buildDeps({ caller = "owner-1", platformRoles = ["platform_owner"], world }) {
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

test("suspend: existing contributor gets suspended_at set", async () => {
  const w = {
    members: [
      { site_id: "s1", user_id: "u1", role: "contributor", is_family: false, suspended_at: null },
    ],
  }
  const { deps, logs } = buildDeps({ world: w })
  const r = await suspendSiteMemberWithDeps(deps, { siteId: "s1", targetUserId: "u1" })
  assert.equal(r.ok, true)
  assert.equal(r.suspended, true)
  assert.equal(r.autoCreatedMembership, false)
  assert.ok(w.members[0].suspended_at)
  const log = logs.find((l) => l.action === "memorial_member_suspended")
  assert.ok(log)
  assert.equal(log.details.autoCreatedMembership, false)
})

test("suspend: visitor (no membership) auto-creates suspended contributor row", async () => {
  const w = { members: [] }
  const { deps, logs } = buildDeps({ world: w })
  const r = await suspendSiteMemberWithDeps(deps, { siteId: "s1", targetUserId: "visitor-1" })
  assert.equal(r.ok, true)
  assert.equal(r.autoCreatedMembership, true)
  assert.equal(w.members.length, 1)
  assert.equal(w.members[0].role, "contributor")
  assert.ok(w.members[0].suspended_at)
  const log = logs.find((l) => l.action === "memorial_member_suspended")
  assert.ok(log)
  assert.equal(log.details.autoCreatedMembership, true)
})

test("suspend: already suspended is rejected", async () => {
  const w = {
    members: [
      {
        site_id: "s1",
        user_id: "u1",
        role: "contributor",
        is_family: false,
        suspended_at: "2026-01-01T00:00:00Z",
      },
    ],
  }
  const { deps } = buildDeps({ world: w })
  const r = await suspendSiteMemberWithDeps(deps, { siteId: "s1", targetUserId: "u1" })
  assert.equal(r.ok, false)
  assert.match(r.error, /already suspended/i)
})

test("reinstate: clears suspended_at", async () => {
  const w = {
    members: [
      {
        site_id: "s1",
        user_id: "u1",
        role: "contributor",
        is_family: false,
        suspended_at: "2026-01-01T00:00:00Z",
      },
    ],
  }
  const { deps, logs } = buildDeps({ world: w })
  const r = await reinstateSiteMemberWithDeps(deps, { siteId: "s1", targetUserId: "u1" })
  assert.equal(r.ok, true)
  assert.equal(r.suspended, false)
  assert.equal(w.members[0].suspended_at, null)
  assert.ok(logs.find((l) => l.action === "memorial_member_reinstated"))
})

test("reinstate: not suspended is rejected", async () => {
  const w = {
    members: [
      { site_id: "s1", user_id: "u1", role: "contributor", is_family: false, suspended_at: null },
    ],
  }
  const { deps } = buildDeps({ world: w })
  const r = await reinstateSiteMemberWithDeps(deps, { siteId: "s1", targetUserId: "u1" })
  assert.equal(r.ok, false)
  assert.match(r.error, /not currently suspended/i)
})

test("suspend: rejects self-targeting", async () => {
  const w = {
    members: [
      {
        site_id: "s1",
        user_id: "owner-1",
        role: "memorial_admin",
        is_family: false,
        suspended_at: null,
      },
    ],
  }
  const { deps } = buildDeps({ world: w })
  const r = await suspendSiteMemberWithDeps(deps, { siteId: "s1", targetUserId: "owner-1" })
  assert.equal(r.ok, false)
  assert.match(r.error, /your own/i)
})

test("suspend: rejects unauthenticated caller", async () => {
  const w = { members: [] }
  const r = await suspendSiteMemberWithDeps(
    {
      authClient: makeAuthClient({ userId: null }),
      adminClientFactory: () => makeAdmin(w),
      logActivity: async () => {},
    },
    { siteId: "s1", targetUserId: "u1" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /signed in/i)
})

test("suspend: rejects missing args", async () => {
  const w = { members: [] }
  const { deps } = buildDeps({ world: w })
  const a = await suspendSiteMemberWithDeps(deps, { siteId: "", targetUserId: "u1" })
  assert.equal(a.ok, false)
  const b = await suspendSiteMemberWithDeps(deps, { siteId: "s1", targetUserId: "" })
  assert.equal(b.ok, false)
})
