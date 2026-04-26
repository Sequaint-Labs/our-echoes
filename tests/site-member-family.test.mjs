import test from "node:test"
import assert from "node:assert/strict"

import { setSiteMemberFamilyWithDeps } from "../app/admin/members/site-member-lifecycle.mjs"

// Reuse the same in-memory world shape as tests/site-member-lifecycle.test.mjs.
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

test("setFamily: marks an existing contributor as family", async () => {
  const w = { members: [{ site_id: "s1", user_id: "u1", role: "contributor", is_family: false }] }
  const { deps, logs } = buildDeps({ world: w })
  const r = await setSiteMemberFamilyWithDeps(deps, {
    siteId: "s1",
    targetUserId: "u1",
    isFamily: true,
  })
  assert.equal(r.ok, true)
  assert.equal(r.isFamily, true)
  assert.equal(r.role, "contributor")
  assert.equal(r.createdMembership, false)
  assert.equal(w.members[0].is_family, true)
  const setLog = logs.find((l) => l.action === "memorial_member_family_set")
  assert.ok(setLog, "logs memorial_member_family_set")
  assert.equal(setLog.details.isFamily, true)
  assert.equal(setLog.details.createdMembership, false)
})

test("setFamily: unmarks a family member without changing role", async () => {
  const w = {
    members: [{ site_id: "s1", user_id: "u1", role: "memorial_admin", is_family: true }],
  }
  const { deps } = buildDeps({ world: w })
  const r = await setSiteMemberFamilyWithDeps(deps, {
    siteId: "s1",
    targetUserId: "u1",
    isFamily: false,
  })
  assert.equal(r.ok, true)
  assert.equal(r.isFamily, false)
  assert.equal(r.role, "memorial_admin")
  assert.equal(w.members[0].is_family, false)
  assert.equal(w.members[0].role, "memorial_admin", "role unchanged")
})

test("setFamily: visitor (no membership) auto-creates contributor membership and marks family", async () => {
  const w = { members: [] }
  const { deps, logs } = buildDeps({ world: w })
  const r = await setSiteMemberFamilyWithDeps(deps, {
    siteId: "s1",
    targetUserId: "visitor-1",
    isFamily: true,
  })
  assert.equal(r.ok, true)
  assert.equal(r.isFamily, true)
  assert.equal(r.role, "contributor")
  assert.equal(r.createdMembership, true)
  assert.equal(w.members.length, 1)
  assert.equal(w.members[0].role, "contributor")
  assert.equal(w.members[0].is_family, true)
  // Both an "added" and a "family_set" log should fire.
  assert.ok(logs.some((l) => l.action === "memorial_member_added"))
  assert.ok(logs.some((l) => l.action === "memorial_member_family_set"))
})

test("setFamily: visitor + isFamily=false is a no-op success", async () => {
  const w = { members: [] }
  const { deps, logs } = buildDeps({ world: w })
  const r = await setSiteMemberFamilyWithDeps(deps, {
    siteId: "s1",
    targetUserId: "visitor-2",
    isFamily: false,
  })
  assert.equal(r.ok, true)
  assert.equal(r.isFamily, false)
  assert.equal(r.role, null)
  assert.equal(r.createdMembership, false)
  assert.equal(w.members.length, 0, "no membership inserted")
  assert.equal(logs.length, 0, "no logs written for no-op")
})

test("setFamily: forbidden when caller has no managing role", async () => {
  const w = { members: [{ site_id: "s1", user_id: "u1", role: "contributor", is_family: false }] }
  const { deps } = buildDeps({ world: w, caller: "rando", platformRoles: [] })
  // Override admin client to also resolve caller's site role to "contributor"
  // (i.e. not memorial_owner). Use a custom admin that returns contributor for
  // the caller's site_memberships lookup.
  const customAdmin = makeAdmin(w)
  customAdmin.from = ((orig) => (table) => {
    if (table === "site_memberships") {
      const builder = orig(table)
      const origSelect = builder.select.bind(builder)
      builder.select = (...args) => {
        const sb = origSelect(...args)
        return sb
      }
      return builder
    }
    return orig(table)
  })(customAdmin.from.bind(customAdmin))
  // Caller's membership row says "contributor" -> not authorized.
  w.members.push({ site_id: "s1", user_id: "rando", role: "contributor", is_family: false })
  const r = await setSiteMemberFamilyWithDeps(
    {
      ...deps,
      adminClientFactory: () => customAdmin,
    },
    { siteId: "s1", targetUserId: "u1", isFamily: true },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /Memorial Owner|Platform Admin/i)
})

test("setFamily: rejects missing siteId / targetUserId", async () => {
  const w = { members: [] }
  const { deps } = buildDeps({ world: w })
  const a = await setSiteMemberFamilyWithDeps(deps, {
    siteId: "",
    targetUserId: "u1",
    isFamily: true,
  })
  assert.equal(a.ok, false)
  const b = await setSiteMemberFamilyWithDeps(deps, {
    siteId: "s1",
    targetUserId: "",
    isFamily: true,
  })
  assert.equal(b.ok, false)
})

test("setFamily: rejects unauthenticated caller", async () => {
  const w = { members: [] }
  const r = await setSiteMemberFamilyWithDeps(
    {
      authClient: makeAuthClient({ userId: null }),
      adminClientFactory: () => makeAdmin(w),
      logActivity: async () => {},
    },
    { siteId: "s1", targetUserId: "u1", isFamily: true },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /signed in/i)
})
