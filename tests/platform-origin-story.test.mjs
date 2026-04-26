import test from "node:test"
import assert from "node:assert/strict"

import {
  ORIGIN_STORY_DEFAULTS,
  PLATFORM_ORIGIN_STORY_KEYS,
  getOriginStorySettingsWithDeps,
  mapPlatformSettingsToContent,
  saveOriginStorySettingsWithDeps,
  toPlatformSettingsRows,
} from "../lib/platform-settings/origin-story-core.mjs"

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

function makeAdminClient({ initialRows = [] } = {}) {
  // Stored as a Map<key, { value, description, updated_at, updated_by }>.
  const rows = new Map()
  for (const r of initialRows) {
    rows.set(r.key, { value: r.value, description: r.description ?? null, updated_at: r.updated_at ?? null, updated_by: r.updated_by ?? null })
  }
  const upserts = []
  return {
    from(table) {
      assert.equal(table, "platform_settings")
      return {
        select() {
          return {
            in(_col, keys) {
              return {
                async then(resolve) {
                  const matched = []
                  for (const k of keys) {
                    if (rows.has(k)) {
                      matched.push({ key: k, value: rows.get(k).value })
                    }
                  }
                  resolve({ data: matched, error: null })
                },
              }
            },
          }
        },
        upsert(payload) {
          upserts.push(payload)
          for (const r of payload) {
            rows.set(r.key, {
              value: r.value,
              description: r.description ?? null,
              updated_at: r.updated_at ?? null,
              updated_by: r.updated_by ?? null,
            })
          }
          return {
            async then(resolve) {
              resolve({ error: null })
            },
          }
        },
      }
    },
    __rows: rows,
    __upserts: upserts,
  }
}

test("mapPlatformSettingsToContent returns defaults when empty", () => {
  const content = mapPlatformSettingsToContent([])
  assert.deepEqual(content, ORIGIN_STORY_DEFAULTS)
})

test("toPlatformSettingsRows round-trips through mapPlatformSettingsToContent", () => {
  const original = {
    ...ORIGIN_STORY_DEFAULTS,
    homeVisibility: "full",
    createVisibility: "off",
    donationVisibility: "light",
    supportPromptMode: "footer_only",
    homeTitle: "Hello world",
    homeExcerpt: "Excerpt",
    storyTitle: "Title",
    storyBody: "Body",
    lightReference: "Light",
  }
  const rows = toPlatformSettingsRows(original, "u-actor")
  for (const r of rows) {
    assert.equal(r.updated_by, "u-actor")
    assert.ok(r.updated_at)
  }
  const roundTripped = mapPlatformSettingsToContent(
    rows.map(({ key, value }) => ({ key, value })),
  )
  assert.deepEqual(roundTripped, original)
})

test("getOriginStorySettingsWithDeps returns defaults when no rows present", async () => {
  const admin = makeAdminClient()
  const content = await getOriginStorySettingsWithDeps({ adminClientFactory: () => admin })
  assert.deepEqual(content, ORIGIN_STORY_DEFAULTS)
})

test("save: happy path by Platform Admin upserts all keys and logs", async () => {
  const admin = makeAdminClient()
  const logged = []
  const result = await saveOriginStorySettingsWithDeps(
    {
      authClient: makeAuthClient({ userId: "u-admin", roles: ["platform_admin"] }),
      adminClientFactory: () => admin,
      logActivity: (params) => logged.push(params),
    },
    {
      homeTitle: "  New title  ",
      homeVisibility: "full",
      donationVisibility: "off",
      supportPromptMode: "footer_only",
    },
  )
  assert.equal(result.ok, true)
  assert.equal(result.content.homeTitle, "New title", "title is trimmed")
  assert.equal(result.content.homeVisibility, "full")
  assert.equal(result.content.donationVisibility, "off")
  assert.equal(result.content.supportPromptMode, "footer_only")
  assert.equal(admin.__upserts.length, 1)
  // All 9 keys must be present in the upsert payload.
  const keys = admin.__upserts[0].map((r) => r.key).sort()
  assert.deepEqual(keys, Object.values(PLATFORM_ORIGIN_STORY_KEYS).sort())
  // updated_by attribution is recorded.
  for (const r of admin.__upserts[0]) {
    assert.equal(r.updated_by, "u-admin")
  }
  // Activity log entry is recorded.
  assert.equal(logged.length, 1)
  assert.equal(logged[0].action, "platform_origin_story_updated")
  assert.equal(logged[0].userId, "u-admin")
  assert.equal(logged[0].details.homeVisibility, "full")
})

test("save: rejects unauthenticated caller", async () => {
  const admin = makeAdminClient()
  const result = await saveOriginStorySettingsWithDeps(
    {
      authClient: makeAuthClient({ userId: null }),
      adminClientFactory: () => admin,
    },
    { homeTitle: "x" },
  )
  assert.equal(result.ok, false)
  assert.match(result.error, /signed in/i)
  assert.equal(admin.__upserts.length, 0)
})

test("save: rejects non-platform caller", async () => {
  const admin = makeAdminClient()
  const result = await saveOriginStorySettingsWithDeps(
    {
      authClient: makeAuthClient({ userId: "u-mortal", roles: [] }),
      adminClientFactory: () => admin,
    },
    { homeTitle: "x" },
  )
  assert.equal(result.ok, false)
  assert.match(result.error, /Platform Owner or Platform Admin/i)
  assert.equal(admin.__upserts.length, 0)
})

test("save: visibility toggles round-trip and are normalized", async () => {
  const admin = makeAdminClient()
  // Save first with full visibility.
  await saveOriginStorySettingsWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_owner"] }),
      adminClientFactory: () => admin,
    },
    {
      homeVisibility: "full",
      createVisibility: "off",
      donationVisibility: "light",
      supportPromptMode: "footer_and_page",
    },
  )
  // A subsequent read should reflect the stored values.
  const fetched = await getOriginStorySettingsWithDeps({ adminClientFactory: () => admin })
  assert.equal(fetched.homeVisibility, "full")
  assert.equal(fetched.createVisibility, "off")
  assert.equal(fetched.donationVisibility, "light")
  assert.equal(fetched.supportPromptMode, "footer_and_page")

  // Saving an unknown visibility falls back to "light"; saving an unknown
  // support prompt mode falls back to "footer_and_page".
  const result = await saveOriginStorySettingsWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_owner"] }),
      adminClientFactory: () => admin,
    },
    { homeVisibility: "garbage", supportPromptMode: "nonsense" },
  )
  assert.equal(result.ok, true)
  assert.equal(result.content.homeVisibility, "light")
  assert.equal(result.content.supportPromptMode, "footer_and_page")
  // Untouched fields remain at their previously saved values.
  assert.equal(result.content.createVisibility, "off")
  assert.equal(result.content.donationVisibility, "light")
})

test("save: empty/whitespace text inputs preserve current values (don't blank fields)", async () => {
  const admin = makeAdminClient()
  // Seed with a known title.
  await saveOriginStorySettingsWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_admin"] }),
      adminClientFactory: () => admin,
    },
    { homeTitle: "Established title" },
  )
  // Now save with whitespace-only title — current value should be preserved.
  const result = await saveOriginStorySettingsWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_admin"] }),
      adminClientFactory: () => admin,
    },
    { homeTitle: "   " },
  )
  assert.equal(result.ok, true)
  assert.equal(result.content.homeTitle, "Established title")
})

test("save: trims surrounding whitespace from text inputs", async () => {
  const admin = makeAdminClient()
  const result = await saveOriginStorySettingsWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", roles: ["platform_admin"] }),
      adminClientFactory: () => admin,
    },
    {
      homeTitle: "  Trimmed Title  ",
      lightReference: "  Trimmed reference  ",
      storyBody: "\n\nBody copy with newlines\n\n",
    },
  )
  assert.equal(result.ok, true)
  assert.equal(result.content.homeTitle, "Trimmed Title")
  assert.equal(result.content.lightReference, "Trimmed reference")
  assert.equal(result.content.storyBody, "Body copy with newlines")
})

test("save: suspended platform admin is rejected (no active role)", async () => {
  const admin = makeAdminClient()
  // Custom auth client where the membership row carries a suspended_at value.
  const authClient = {
    auth: {
      async getUser() {
        return { data: { user: { id: "u-suspended" } } }
      },
    },
    from() {
      return {
        select() {
          return {
            eq() {
              return {
                async then(resolve) {
                  resolve({
                    data: [{ role: "platform_admin", suspended_at: "2026-04-26T00:00:00Z" }],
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
  const result = await saveOriginStorySettingsWithDeps(
    { authClient, adminClientFactory: () => admin },
    { homeTitle: "x" },
  )
  assert.equal(result.ok, false)
  assert.match(result.error, /Platform Owner or Platform Admin/i)
})
