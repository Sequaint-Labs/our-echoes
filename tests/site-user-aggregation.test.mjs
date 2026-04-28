import test from "node:test"
import assert from "node:assert/strict"

import {
  buildSiteMemberRows,
  normalizeMemorialRole,
  collectDistinctUserIds,
} from "../app/admin/members/site-user-aggregation.mjs"

test("normalizeMemorialRole accepts canonical roles only", () => {
  // Legacy memorial_owner is normalized to memorial_admin during the
  // consolidation transition window.
  assert.equal(normalizeMemorialRole("memorial_owner"), "memorial_admin")
  assert.equal(normalizeMemorialRole("memorial_admin"), "memorial_admin")
  assert.equal(normalizeMemorialRole("contributor"), "contributor")
  assert.equal(normalizeMemorialRole("visitor"), null)
  assert.equal(normalizeMemorialRole("admin"), null)
  assert.equal(normalizeMemorialRole(null), null)
  assert.equal(normalizeMemorialRole(undefined), null)
})

test("collectDistinctUserIds skips empty/non-string ids", () => {
  const ids = collectDistinctUserIds([
    { user_id: "a" },
    { user_id: "b" },
    { user_id: "a" },
    { user_id: "" },
    { user_id: null },
    null,
  ])
  assert.deepEqual([...ids].sort(), ["a", "b"])
})

test("buildSiteMemberRows: only users with membership rows are included", () => {
  const rows = buildSiteMemberRows({
    memberships: [
      { user_id: "owner-1", role: "memorial_owner", is_family: true },
      { user_id: "admin-1", role: "memorial_admin", is_family: false },
      { user_id: "contrib-1", role: "contributor" },
    ],
    media: [{ user_id: "visitor-1" }, { user_id: "owner-1" }],
    messages: [{ user_id: "visitor-1" }],
    comments: [{ user_id: "visitor-2" }],
    profiles: [
      { id: "owner-1", full_name: "Zoe Owner", email: "z@x.io", created_at: "2025-01-01T00:00:00Z" },
      { id: "admin-1", full_name: "Adam Admin", email: "a@x.io", created_at: "2025-02-01T00:00:00Z" },
      { id: "contrib-1", full_name: "Cam Contrib", email: "c@x.io", created_at: "2025-03-01T00:00:00Z" },
      { id: "visitor-1", full_name: "Beth Visitor", email: "b@x.io", created_at: "2025-04-01T00:00:00Z" },
      { id: "visitor-2", full_name: null, email: "later@x.io", created_at: "2025-05-01T00:00:00Z" },
    ],
    currentUserId: "owner-1",
  })

  // Only users with a membership row appear; content-only authors are excluded
  assert.deepEqual(
    rows.map((r) => r.userId),
    ["admin-1", "owner-1", "contrib-1"],
  )

  const owner = rows.find((r) => r.userId === "owner-1")
  assert.ok(owner)
  assert.equal(owner.role, "memorial_admin")
  assert.equal(owner.isFamily, true)
  assert.equal(owner.isCurrentUser, true)
  const admin = rows.find((r) => r.userId === "admin-1")
  assert.equal(admin.isFamily, false)
  assert.deepEqual(owner.counts, { media: 1, messages: 0, comments: 0 })
  assert.equal(owner.fullName, "Zoe Owner")
  assert.equal(owner.email, "z@x.io")
  assert.equal(owner.joinedAt, "2025-01-01T00:00:00Z")
})

test("buildSiteMemberRows: content-only users without membership are excluded", () => {
  const rows = buildSiteMemberRows({
    memberships: [],
    media: [],
    messages: [],
    comments: [
      { user_id: "u-zed" },
      { user_id: "u-alpha" },
    ],
    profiles: [
      { id: "u-zed", full_name: "Zed", email: "z@x.io" },
      { id: "u-alpha", full_name: "Alpha", email: "a@x.io" },
    ],
    currentUserId: null,
  })

  assert.deepEqual(rows, [])
})

test("buildSiteMemberRows: ignores membership rows with unknown roles", () => {
  const rows = buildSiteMemberRows({
    memberships: [
      { user_id: "u-bad", role: "platform_owner" },
      { user_id: "u-ok", role: "contributor" },
    ],
    media: [],
    messages: [],
    comments: [],
    profiles: [
      { id: "u-bad", full_name: "Bad Role", email: "x@x.io" },
      { id: "u-ok", full_name: "Ok Role", email: "y@x.io" },
    ],
  })
  // u-bad has no contributions and no valid role: dropped
  assert.deepEqual(
    rows.map((r) => r.userId),
    ["u-ok"],
  )
})

test("buildSiteMemberRows: counts sum across multiple rows for the same user", () => {
  const rows = buildSiteMemberRows({
    memberships: [{ user_id: "u", role: "contributor" }],
    media: [{ user_id: "u" }, { user_id: "u" }, { user_id: "u" }],
    messages: [{ user_id: "u" }, { user_id: "u" }],
    comments: [{ user_id: "u" }],
    profiles: [{ id: "u", full_name: "Counter", email: "c@x.io" }],
  })
  assert.equal(rows.length, 1)
  assert.deepEqual(rows[0].counts, { media: 3, messages: 2, comments: 1 })
})

test("buildSiteMemberRows: empty inputs produce empty output", () => {
  assert.deepEqual(buildSiteMemberRows({}), [])
  assert.deepEqual(buildSiteMemberRows(), [])
})
