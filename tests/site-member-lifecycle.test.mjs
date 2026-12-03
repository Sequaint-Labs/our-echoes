import test from "node:test"
import assert from "node:assert/strict"

import {
  addOrUpdateSiteMemberWithDeps,
  generateTempPassword,
  removeSiteMemberWithDeps,
  resetSiteMemberPasswordWithDeps,
  sendSiteMemberMagicLinkWithDeps,
  updateSiteMemberNameWithDeps,
} from "../app/admin/members/site-member-lifecycle.mjs"

// ---------- Auth client mock (caller identity + platform_memberships) ----------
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

// ---------- Admin (service-role) client mock ----------
//
// World shape:
//   members:   Array<{ site_id, user_id, role, granted_by? }>
//   profiles:  Array<{ id, email?, full_name? }>
//   authUsers: Map<email-lower, { id, email }>
function makeAdmin(world) {
  const calls = (world.calls = world.calls ?? [])
  const members = world.members ?? (world.members = [])
  const profiles = world.profiles ?? (world.profiles = [])
  const authUsers = world.authUsers ?? new Map()

  function profileById(id) {
    return profiles.find((p) => p.id === id) ?? null
  }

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
        async updateUserById(id, patch) {
          calls.push({ op: "updateUserById", id, patch })
          return { data: { user: { id } }, error: null }
        },
        async getUserById(id) {
          for (const u of authUsers.values()) {
            if (u.id === id) return { data: { user: u }, error: null }
          }
          return { data: { user: null }, error: null }
        },
        async generateLink({ type, email }) {
          calls.push({ op: "generateLink", type, email })
          return {
            data: { properties: { action_link: `https://example.test/auth?token=${type}` } },
            error: null,
          }
        },
      },
    },
    from(table) {
      if (table === "profiles") {
        return {
          select() {
            const filter = {}
            const builder = {
              eq(col, val) {
                filter[col] = val
                return builder
              },
              maybeSingle() {
                const row = profiles.find((p) =>
                  Object.entries(filter).every(([k, v]) => p[k] === v),
                )
                return Promise.resolve({ data: row ? { ...row } : null, error: null })
              },
            }
            return builder
          },
          upsert(row) {
            calls.push({ op: "profile-upsert", row })
            const existing = profileById(row.id)
            if (existing) Object.assign(existing, row)
            else profiles.push({ ...row })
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
          delete() {
            const filter = {}
            const builder = {
              eq(col, val) {
                filter[col] = val
                return builder
              },
              then(resolve, reject) {
                for (let i = members.length - 1; i >= 0; i--) {
                  if (Object.entries(filter).every(([k, v]) => members[i][k] === v)) {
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

function world({
  members = [],
  profiles = [],
  authUsers = [],
} = {}) {
  return {
    members,
    profiles,
    authUsers: new Map(authUsers.map((u) => [u.email.toLowerCase(), u])),
    calls: [],
  }
}

const platformOwner = (id = "caller-1") => ({ userId: id, platformRoles: ["platform_owner"] })

// ============================================================================
// generateTempPassword
// ============================================================================

test("generateTempPassword: returns 16-character string", () => {
  const a = generateTempPassword()
  const b = generateTempPassword()
  assert.equal(typeof a, "string")
  assert.equal(a.length, 16)
  assert.equal(b.length, 16)
  assert.notEqual(a, b, "should be random")
})

// ============================================================================
// addOrUpdateSiteMemberWithDeps + fullName
// ============================================================================

test("addOrUpdate: new-user path sets profiles.full_name from fullName param", async () => {
  const w = world()
  w.nextUserId = "u-new"
  const r = await addOrUpdateSiteMemberWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(w),
      generateTempPassword: () => "FixedTemp1234567",
    },
    { siteId: "s1", email: "fresh@example.com", role: "contributor", fullName: " Jane Doe " },
  )
  assert.equal(r.ok, true)
  const upserts = w.calls.filter((c) => c.op === "profile-upsert")
  assert.ok(upserts.length >= 1, "should upsert profile")
  assert.equal(upserts[0].row.full_name, "Jane Doe", "trimmed name written")
  assert.equal(upserts[0].row.email, "fresh@example.com")
})

test("addOrUpdate: existing user with existing name is NOT overwritten on add", async () => {
  const w = world({
    authUsers: [{ id: "u9", email: "bob@example.com" }],
    profiles: [{ id: "u9", email: "bob@example.com", full_name: "Existing Name" }],
  })
  const r = await addOrUpdateSiteMemberWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(w),
    },
    { siteId: "s1", email: "bob@example.com", role: "memorial_admin", fullName: "Override Me" },
  )
  assert.equal(r.ok, true)
  const profile = w.profiles.find((p) => p.id === "u9")
  assert.equal(profile.full_name, "Existing Name", "existing name preserved")
  // No profile-upsert with full_name override should be present.
  const overrides = w.calls.filter(
    (c) => c.op === "profile-upsert" && c.row?.full_name === "Override Me",
  )
  assert.equal(overrides.length, 0)
})

test("addOrUpdate: existing user with null name gets fullName filled in", async () => {
  const w = world({
    authUsers: [{ id: "u9", email: "bob@example.com" }],
    profiles: [{ id: "u9", email: "bob@example.com", full_name: null }],
  })
  const r = await addOrUpdateSiteMemberWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(w),
    },
    { siteId: "s1", email: "bob@example.com", role: "memorial_admin", fullName: "Bob" },
  )
  assert.equal(r.ok, true)
  const profile = w.profiles.find((p) => p.id === "u9")
  assert.equal(profile.full_name, "Bob")
})

test("addOrUpdate: omitting fullName on existing user leaves profile untouched", async () => {
  const w = world({
    authUsers: [{ id: "u9", email: "bob@example.com" }],
    profiles: [{ id: "u9", email: "bob@example.com", full_name: null }],
  })
  await addOrUpdateSiteMemberWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(w),
    },
    { siteId: "s1", email: "bob@example.com", role: "memorial_admin" },
  )
  const profile = w.profiles.find((p) => p.id === "u9")
  assert.equal(profile.full_name, null)
})

// ============================================================================
// updateSiteMemberNameWithDeps
// ============================================================================

test("updateName: rejects non-platform / non-owner caller", async () => {
  const w = world({
    members: [{ site_id: "s1", user_id: "u9", role: "memorial_admin" }],
    profiles: [{ id: "u9", full_name: "Old" }],
  })
  const r = await updateSiteMemberNameWithDeps(
    {
      authClient: makeAuthClient({ userId: "intruder", platformRoles: [] }),
      adminClientFactory: () => makeAdmin(w),
    },
    { siteId: "s1", targetUserId: "u9", fullName: "New" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /Memorial Admin or a Platform Admin/i)
})

test("updateName: 404 when target is not a member", async () => {
  const w = world({ profiles: [{ id: "u9", full_name: "Whatever" }] })
  const r = await updateSiteMemberNameWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(w),
    },
    { siteId: "s1", targetUserId: "u9", fullName: "X" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /not a member/i)
})

test("updateName: trims, writes, logs, and returns name", async () => {
  const w = world({
    members: [{ site_id: "s1", user_id: "u9", role: "memorial_admin" }],
    profiles: [{ id: "u9", email: "u9@x.test", full_name: "Old Name" }],
  })
  const logs = []
  const r = await updateSiteMemberNameWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(w),
      logActivity: (p) => logs.push(p),
    },
    { siteId: "s1", targetUserId: "u9", fullName: "  New Name  " },
  )
  assert.equal(r.ok, true)
  assert.equal(r.fullName, "New Name")
  assert.equal(w.profiles[0].full_name, "New Name")
  // profiles.email is NOT NULL; PostgREST upsert is INSERT...ON CONFLICT, so
  // the upsert payload must always carry email or PG raises a not-null
  // violation. Asserting that the resulting profile row keeps its email.
  assert.equal(w.profiles[0].email, "u9@x.test")
  const upsertCall = w.calls.find(
    (c) => c.op === "profile-upsert" && c.row?.full_name === "New Name",
  )
  assert.ok(upsertCall, "should record a profile-upsert with the new name")
  assert.equal(upsertCall.row.email, "u9@x.test", "upsert payload includes email")
  assert.equal(logs[0].action, "memorial_member_name_updated")
  assert.equal(logs[0].details.previousName, "Old Name")
  assert.equal(logs[0].details.nextName, "New Name")
  assert.equal(logs[0].siteId, "s1")
})

test("updateName: empty string clears name (stores null)", async () => {
  const w = world({
    members: [{ site_id: "s1", user_id: "u9", role: "memorial_admin" }],
    profiles: [{ id: "u9", full_name: "Old Name" }],
  })
  const r = await updateSiteMemberNameWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(w),
    },
    { siteId: "s1", targetUserId: "u9", fullName: "" },
  )
  assert.equal(r.ok, true)
  assert.equal(r.fullName, null)
  assert.equal(w.profiles[0].full_name, null)
})

test("updateName: rejects names longer than 200 chars", async () => {
  const w = world({
    members: [{ site_id: "s1", user_id: "u9", role: "memorial_admin" }],
    profiles: [{ id: "u9", full_name: "Old" }],
  })
  const r = await updateSiteMemberNameWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(w),
    },
    { siteId: "s1", targetUserId: "u9", fullName: "x".repeat(201) },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /200/)
})

test("updateName: allows last-Owner self-rename (rename is independent of last-Owner protection)", async () => {
  // Caller IS the last Memorial Admin; renaming themselves should be allowed.
  const w = world({
    members: [{ site_id: "s1", user_id: "u-self", role: "memorial_admin" }],
    profiles: [{ id: "u-self", full_name: "Old Self" }],
  })
  const r = await updateSiteMemberNameWithDeps(
    {
      authClient: makeAuthClient({ userId: "u-self", platformRoles: ["platform_owner"] }),
      adminClientFactory: () => makeAdmin(w),
    },
    { siteId: "s1", targetUserId: "u-self", fullName: "New Self" },
  )
  assert.equal(r.ok, true)
  assert.equal(w.profiles[0].full_name, "New Self")
})

// ============================================================================
// resetSiteMemberPasswordWithDeps
// ============================================================================

test("resetPassword: rejects unauthorized caller", async () => {
  const w = world({
    members: [{ site_id: "s1", user_id: "u9", role: "contributor" }],
  })
  const r = await resetSiteMemberPasswordWithDeps(
    {
      authClient: makeAuthClient({ userId: "intruder", platformRoles: [] }),
      adminClientFactory: () => makeAdmin(w),
    },
    { siteId: "s1", targetUserId: "u9" },
  )
  assert.equal(r.ok, false)
})

test("resetPassword: returns 16-char tempPassword, updates user, logs", async () => {
  const w = world({
    members: [{ site_id: "s1", user_id: "u9", role: "contributor" }],
  })
  const logs = []
  const r = await resetSiteMemberPasswordWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(w),
      logActivity: (p) => logs.push(p),
    },
    { siteId: "s1", targetUserId: "u9" },
  )
  assert.equal(r.ok, true)
  assert.equal(typeof r.tempPassword, "string")
  assert.equal(r.tempPassword.length, 16)
  const updateCall = w.calls.find((c) => c.op === "updateUserById")
  assert.ok(updateCall, "should call auth.admin.updateUserById")
  assert.equal(updateCall.id, "u9")
  assert.equal(updateCall.patch.password, r.tempPassword)
  assert.equal(logs[0].action, "memorial_member_password_reset")
  // Must NOT log the password.
  assert.equal(logs[0].details.password, undefined)
  assert.equal(logs[0].details.tempPassword, undefined)
})

test("resetPassword: 404 when target is not a member of the site", async () => {
  const w = world()
  const r = await resetSiteMemberPasswordWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(w),
    },
    { siteId: "s1", targetUserId: "u9" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /not a member/i)
})

// ============================================================================
// sendSiteMemberMagicLinkWithDeps
// ============================================================================

test("magicLink: rejects unauthorized caller", async () => {
  const w = world({
    members: [{ site_id: "s1", user_id: "u9", role: "contributor" }],
    profiles: [{ id: "u9", email: "u9@x.test" }],
  })
  const r = await sendSiteMemberMagicLinkWithDeps(
    {
      authClient: makeAuthClient({ userId: "intruder", platformRoles: [] }),
      adminClientFactory: () => makeAdmin(w),
    },
    { siteId: "s1", targetUserId: "u9" },
  )
  assert.equal(r.ok, false)
})

test("magicLink: 404 when target not a member", async () => {
  const w = world({ profiles: [{ id: "u9", email: "u9@x.test" }] })
  const r = await sendSiteMemberMagicLinkWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(w),
    },
    { siteId: "s1", targetUserId: "u9" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /not a member/i)
})

test("magicLink: calls generateLink with email and logs activity", async () => {
  const w = world({
    members: [{ site_id: "s1", user_id: "u9", role: "contributor" }],
    profiles: [{ id: "u9", email: "u9@x.test" }],
    authUsers: [{ id: "u9", email: "u9@x.test" }],
  })
  const logs = []
  const r = await sendSiteMemberMagicLinkWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(w),
      logActivity: (p) => logs.push(p),
    },
    { siteId: "s1", targetUserId: "u9" },
  )
  assert.equal(r.ok, true)
  assert.equal(r.email, "u9@x.test")
  const linkCall = w.calls.find((c) => c.op === "generateLink")
  assert.ok(linkCall)
  assert.equal(linkCall.type, "magiclink")
  assert.equal(linkCall.email, "u9@x.test")
  assert.equal(logs[0].action, "memorial_member_magic_link_sent")
  // Must NOT log link/token.
  const detailsStr = JSON.stringify(logs[0].details)
  assert.equal(detailsStr.includes("token"), false)
  assert.equal(detailsStr.includes("action_link"), false)
})

// ============================================================================
// removeSiteMemberWithDeps – sanity that existing path is intact
// ============================================================================

test("remove: still blocks the last Memorial Admin", async () => {
  const w = world({
    members: [{ site_id: "s1", user_id: "u9", role: "memorial_admin" }],
  })
  const r = await removeSiteMemberWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(w),
    },
    { siteId: "s1", targetUserId: "u9" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /last remaining Memorial Admin/i)
})

test("resetPassword: rejects Memorial Admin (restricted to Platform Owner/Admin)", async () => {
  const w = world({
    members: [
      { site_id: "s1", user_id: "ma-1", role: "memorial_admin" },
      { site_id: "s1", user_id: "u9", role: "contributor" },
    ],
  })
  const r = await resetSiteMemberPasswordWithDeps(
    {
      authClient: makeAuthClient({ userId: "ma-1", platformRoles: [] }),
      adminClientFactory: () => makeAdmin(w),
    },
    { siteId: "s1", targetUserId: "u9" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /Only a Platform Admin can reset user passwords/i)
})

test("addOrUpdate: hides createdTempPassword from Memorial Admin for new user", async () => {
  const w = world({
    members: [{ site_id: "s1", user_id: "ma-1", role: "memorial_admin" }],
  })
  w.nextUserId = "u-new-mem"
  const r = await addOrUpdateSiteMemberWithDeps(
    {
      authClient: makeAuthClient({ userId: "ma-1", platformRoles: [] }),
      adminClientFactory: () => makeAdmin(w),
      generateTempPassword: () => "SecretTemp123456",
    },
    { siteId: "s1", email: "family@example.com", role: "contributor" },
  )
  assert.equal(r.ok, true)
  assert.equal(r.createdNewAccount, true)
  assert.equal(r.createdTempPassword, null)
})

test("updateName: Memorial Admin blocked from renaming user who belongs to another site", async () => {
  const w = world({
    members: [
      { site_id: "s1", user_id: "ma-1", role: "memorial_admin" },
      { site_id: "s1", user_id: "u9", role: "contributor" },
      { site_id: "s2", user_id: "u9", role: "memorial_admin" },
    ],
    profiles: [{ id: "u9", email: "u9@example.com", full_name: "Original Name" }],
  })
  const r = await updateSiteMemberNameWithDeps(
    {
      authClient: makeAuthClient({ userId: "ma-1", platformRoles: [] }),
      adminClientFactory: () => makeAdmin(w),
    },
    { siteId: "s1", targetUserId: "u9", fullName: "Hijacked Name" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /belongs to multiple memorials/i)
  assert.equal(w.profiles[0].full_name, "Original Name")

  const platformRes = await updateSiteMemberNameWithDeps(
    {
      authClient: makeAuthClient(platformOwner()),
      adminClientFactory: () => makeAdmin(w),
    },
    { siteId: "s1", targetUserId: "u9", fullName: "Platform Updated" },
  )
  assert.equal(platformRes.ok, true)
  assert.equal(w.profiles[0].full_name, "Platform Updated")
})

test("addOrUpdate: paginated lookup finds existing user on page 2 (>200 users)", async () => {
  const w = world({
    members: [{ site_id: "s1", user_id: "ma-1", role: "memorial_admin" }],
  })
  const admin = makeAdmin(w)
  const page1 = Array.from({ length: 200 }, (_, i) => ({
    id: `u-p1-${i}`,
    email: `user${i}@example.com`,
  }))
  const page2 = [{ id: "u-page2", email: "page2@example.com" }]
  admin.auth.admin.listUsers = async ({ page }) => ({
    data: { users: page === 1 ? page1 : page === 2 ? page2 : [] },
    error: null,
  })
  const r = await addOrUpdateSiteMemberWithDeps(
    {
      authClient: makeAuthClient({ userId: "ma-1", platformRoles: [] }),
      adminClientFactory: () => admin,
    },
    { siteId: "s1", email: "page2@example.com", role: "contributor" },
  )
  assert.equal(r.ok, true)
  assert.equal(r.targetUserId, "u-page2")
  assert.equal(r.createdNewAccount, false)
  assert.equal(w.calls.filter((c) => c.op === "createUser").length, 0)
})
