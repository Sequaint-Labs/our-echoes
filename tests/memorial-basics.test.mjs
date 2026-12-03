import test from "node:test"
import assert from "node:assert/strict"

import { saveMemorialBasicsWithDeps } from "../app/admin/site-setup/memorial-basics-lifecycle.mjs"

function makeAuthClient({ userId, platformRoles = [], siteRolesBySite = {} }) {
  return {
    auth: {
      async getUser() {
        return { data: { user: userId ? { id: userId } : null } }
      },
    },
    from(table) {
      if (table === "platform_memberships") {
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
      }
      if (table === "site_memberships") {
        return {
          select() {
            return {
              eq(_col, userVal) {
                const userMatched = userVal === userId
                return {
                  eq(_col2, siteVal) {
                    if (!userMatched) {
                      return Promise.resolve({ data: [], error: null })
                    }
                    const roles = siteRolesBySite[siteVal] ?? []
                    return Promise.resolve({
                      data: roles.map((r) => ({ role: r })),
                      error: null,
                    })
                  },
                }
              },
            }
          },
        }
      }
      throw new Error(`auth client unexpected table ${table}`)
    },
  }
}

function makeAdminClient({ initialSettings = {}, initialSites = {} } = {}) {
  // initialSettings: { [siteId]: { [key]: value } }
  // initialSites:    { [siteId]: { slug: "...", ...other } }
  const store = {}
  for (const [siteId, kv] of Object.entries(initialSettings)) {
    store[siteId] = { ...kv }
  }
  const sites = {}
  for (const [siteId, row] of Object.entries(initialSites)) {
    sites[siteId] = { id: siteId, ...row }
  }
  const log = { selects: 0, upserts: [], siteUpdates: [] }
  return {
    __store: store,
    __sites: sites,
    __log: log,
    from(table) {
      if (table === "site_settings") {
        return {
          select() {
            return {
              eq(_col, siteId) {
                return {
                  in(_col2, keys) {
                    log.selects += 1
                    const kv = store[siteId] ?? {}
                    const data = []
                    for (const k of keys) {
                      if (k in kv) data.push({ key: k, value: kv[k] })
                    }
                    return Promise.resolve({ data, error: null })
                  },
                }
              },
            }
          },
          upsert(rows) {
            log.upserts.push(rows.map((r) => ({ ...r })))
            for (const r of rows) {
              store[r.site_id] = store[r.site_id] ?? {}
              store[r.site_id][r.key] = r.value
            }
            return Promise.resolve({ error: null })
          },
        }
      }
      if (table === "sites") {
        return {
          select() {
            return {
              eq(col, value) {
                return {
                  maybeSingle() {
                    if (col === "id") {
                      const row = sites[value] ?? null
                      return Promise.resolve({ data: row ? { ...row } : null, error: null })
                    }
                    if (col === "slug") {
                      const found = Object.values(sites).find((s) => s.slug === value)
                      return Promise.resolve({
                        data: found ? { id: found.id } : null,
                        error: null,
                      })
                    }
                    return Promise.resolve({ data: null, error: null })
                  },
                }
              },
            }
          },
          update(patch) {
            return {
              eq(col, value) {
                if (col !== "id") {
                  return Promise.resolve({ error: { message: `unsupported sites.update by ${col}` } })
                }
                const row = sites[value]
                if (!row) {
                  return Promise.resolve({ error: { message: "site not found" } })
                }
                Object.assign(row, patch)
                log.siteUpdates.push({ id: value, patch: { ...patch } })
                return Promise.resolve({ error: null })
              },
            }
          },
        }
      }
      if (table === "site_activity_log") {
        return {
          insert(row) {
            log.activityInserts = log.activityInserts ?? []
            log.activityInserts.push(row)
            return Promise.resolve({ error: null })
          },
        }
      }
      throw new Error(`unexpected admin table ${table}`)
    },
  }
}

test("saveMemorialBasics: rejects unauthenticated", async () => {
  const r = await saveMemorialBasicsWithDeps(
    {
      authClient: makeAuthClient({ userId: null }),
      adminClientFactory: () => makeAdminClient(),
    },
    { siteId: "site-1", memorialName: "Ada" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /signed in/i)
})

test("saveMemorialBasics: rejects non-member", async () => {
  const r = await saveMemorialBasicsWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", platformRoles: [], siteRolesBySite: {} }),
      adminClientFactory: () => makeAdminClient(),
    },
    { siteId: "site-1", memorialName: "Ada" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /permission/i)
})

test("saveMemorialBasics: contributor cannot edit basics", async () => {
  const r = await saveMemorialBasicsWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["contributor"] },
      }),
      adminClientFactory: () => makeAdminClient(),
    },
    { siteId: "site-1", memorialName: "Ada" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /permission/i)
})

test("saveMemorialBasics: memorial admin succeeds; only changed keys upserted", async () => {
  const admin = makeAdminClient({
    initialSettings: {
      "site-1": {
        memorial_name: "Old Name",
        memorial_pronouns: "he/him",
      },
    },
  })
  const logged = []
  const r = await saveMemorialBasicsWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["memorial_admin"] },
      }),
      adminClientFactory: () => admin,
      logActivity: (p) => logged.push(p),
    },
    {
      siteId: "site-1",
      memorialName: "New Name",
      memorialPronouns: "she/her",
    },
  )
  assert.equal(r.ok, true)
  assert.deepEqual(r.changedKeys.sort(), ["memorial_name", "memorial_pronouns"].sort())
  assert.equal(admin.__log.upserts.length, 1)
  const upsertedKeys = admin.__log.upserts[0].map((row) => row.key).sort()
  assert.deepEqual(upsertedKeys, ["memorial_name", "memorial_pronouns"].sort())
  assert.equal(admin.__store["site-1"].memorial_name, "New Name")
  assert.equal(admin.__store["site-1"].memorial_pronouns, "she/her")
})

test("saveMemorialBasics: hero image set then cleared", async () => {
  const admin = makeAdminClient()
  const deps = {
    authClient: makeAuthClient({
      userId: "u1",
      siteRolesBySite: { "site-1": ["memorial_admin"] },
    }),
    adminClientFactory: () => admin,
  }
  const r1 = await saveMemorialBasicsWithDeps(deps, {
    siteId: "site-1",
    heroImageUrl: "https://example.com/hero.jpg",
  })
  assert.equal(r1.ok, true)
  assert.deepEqual(r1.changedKeys, ["hero_image_url"])
  assert.equal(admin.__store["site-1"].hero_image_url, "https://example.com/hero.jpg")

  const r2 = await saveMemorialBasicsWithDeps(deps, {
    siteId: "site-1",
    heroImageUrl: "",
  })
  assert.equal(r2.ok, true)
  assert.deepEqual(r2.changedKeys, ["hero_image_url"])
  assert.equal(admin.__store["site-1"].hero_image_url, "")
})

test("saveMemorialBasics: logActivity is called with memorial_basics_updated and siteId", async () => {
  const admin = makeAdminClient()
  const logged = []
  const r = await saveMemorialBasicsWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["memorial_admin"] },
      }),
      adminClientFactory: () => admin,
      logActivity: (p) => logged.push(p),
    },
    {
      siteId: "site-1",
      memorialName: "Ada",
      heroImageUrl: "https://example.com/h.jpg",
    },
  )
  assert.equal(r.ok, true)
  assert.equal(logged.length, 1)
  assert.equal(logged[0].action, "memorial_basics_updated")
  assert.equal(logged[0].siteId, "site-1")
  assert.equal(logged[0].userId, "u1")
  assert.equal(logged[0].details.hero_image_changed, true)
  assert.deepEqual(
    [...logged[0].details.changedKeys].sort(),
    ["memorial_name", "hero_image_url"].sort(),
  )
})

test("saveMemorialBasics: invalid date format rejected", async () => {
  const r = await saveMemorialBasicsWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["memorial_admin"] },
      }),
      adminClientFactory: () => makeAdminClient(),
    },
    { siteId: "site-1", memorialBirthDate: "not-a-date" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /YYYY-MM-DD/)
})

test("saveMemorialBasics: invalid hero URL rejected", async () => {
  const r = await saveMemorialBasicsWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["memorial_admin"] },
      }),
      adminClientFactory: () => makeAdminClient(),
    },
    { siteId: "site-1", heroImageUrl: "javascript:alert(1)" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /http/i)
})

test("saveMemorialBasics: platform admin can edit any site", async () => {
  const admin = makeAdminClient()
  const r = await saveMemorialBasicsWithDeps(
    {
      authClient: makeAuthClient({
        userId: "p1",
        platformRoles: ["platform_admin"],
      }),
      adminClientFactory: () => admin,
    },
    { siteId: "site-2", memorialName: "Grace" },
  )
  assert.equal(r.ok, true)
  assert.equal(admin.__store["site-2"].memorial_name, "Grace")
})

test("saveMemorialBasics: hero quote and about page fields round-trip", async () => {
  const admin = makeAdminClient()
  const r = await saveMemorialBasicsWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["memorial_admin"] },
      }),
      adminClientFactory: () => admin,
    },
    {
      siteId: "site-1",
      heroQuote: "A short remembered quote.",
      aboutIntro: "She loved gardens.",
      aboutBody: "Para one.\n\nPara two.",
      aboutServiceDetails: "Sunday at 2pm.",
    },
  )
  assert.equal(r.ok, true)
  assert.deepEqual(
    r.changedKeys.sort(),
    ["hero_quote", "about_intro", "about_body", "about_service_details"].sort(),
  )
  assert.equal(admin.__store["site-1"].hero_quote, "A short remembered quote.")
  assert.equal(admin.__store["site-1"].about_intro, "She loved gardens.")
  assert.equal(admin.__store["site-1"].about_body, "Para one.\n\nPara two.")
  assert.equal(admin.__store["site-1"].about_service_details, "Sunday at 2pm.")
})

test("saveMemorialBasics: hero quote over max length rejected", async () => {
  const r = await saveMemorialBasicsWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["memorial_admin"] },
      }),
      adminClientFactory: () => makeAdminClient(),
    },
    { siteId: "site-1", heroQuote: "x".repeat(2001) },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /maximum length/i)
})

test("saveMemorialBasics: memorial admin can change slug; logs memorial_slug_changed", async () => {
  const admin = makeAdminClient({
    initialSites: { "site-1": { slug: "old-slug", name: "Site" } },
  })
  const logged = []
  const r = await saveMemorialBasicsWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["memorial_admin"] },
      }),
      adminClientFactory: () => admin,
      logActivity: (p) => logged.push(p),
    },
    { siteId: "site-1", slug: "new-slug" },
  )
  assert.equal(r.ok, true)
  assert.equal(r.slugChanged, true)
  assert.equal(r.newSlug, "new-slug")
  assert.equal(r.oldSlug, "old-slug")
  assert.equal(admin.__sites["site-1"].slug, "new-slug")
  const slugLog = logged.find((p) => p.action === "memorial_slug_changed")
  assert.ok(slugLog, "expected memorial_slug_changed activity log entry")
  assert.equal(slugLog.details.old_slug, "old-slug")
  assert.equal(slugLog.details.new_slug, "new-slug")
  assert.equal(slugLog.siteId, "site-1")
})

test("saveMemorialBasics: same slug is a no-op (not logged)", async () => {
  const admin = makeAdminClient({
    initialSites: { "site-1": { slug: "same-slug", name: "Site" } },
  })
  const logged = []
  const r = await saveMemorialBasicsWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["memorial_admin"] },
      }),
      adminClientFactory: () => admin,
      logActivity: (p) => logged.push(p),
    },
    { siteId: "site-1", slug: "same-slug", memorialName: "Ada" },
  )
  assert.equal(r.ok, true)
  assert.equal(r.slugChanged, false)
  assert.equal(admin.__sites["site-1"].slug, "same-slug")
  assert.equal(admin.__log.siteUpdates.length, 0)
  assert.equal(logged.find((p) => p.action === "memorial_slug_changed"), undefined)
})

test("saveMemorialBasics: reserved slug rejected", async () => {
  const admin = makeAdminClient({
    initialSites: { "site-1": { slug: "old-slug" } },
  })
  const r = await saveMemorialBasicsWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["memorial_admin"] },
      }),
      adminClientFactory: () => admin,
    },
    { siteId: "site-1", slug: "admin" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /reserved/i)
  assert.equal(admin.__sites["site-1"].slug, "old-slug")
})

test("saveMemorialBasics: taken slug rejected", async () => {
  const admin = makeAdminClient({
    initialSites: {
      "site-1": { slug: "old-slug" },
      "site-2": { slug: "taken-slug" },
    },
  })
  const r = await saveMemorialBasicsWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["memorial_admin"] },
      }),
      adminClientFactory: () => admin,
    },
    { siteId: "site-1", slug: "taken-slug" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /taken/i)
  assert.equal(admin.__sites["site-1"].slug, "old-slug")
})

test("saveMemorialBasics: invalid slug format rejected", async () => {
  const admin = makeAdminClient({
    initialSites: { "site-1": { slug: "old-slug" } },
  })
  const r = await saveMemorialBasicsWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["memorial_admin"] },
      }),
      adminClientFactory: () => admin,
    },
    { siteId: "site-1", slug: "Bad Slug!" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /lowercase|hyphen/i)
})

test("saveMemorialBasics: contributor cannot change slug (only memorial_admin/platform)", async () => {
  const admin = makeAdminClient({
    initialSites: { "site-1": { slug: "old-slug" } },
  })
  const r = await saveMemorialBasicsWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["contributor"] },
      }),
      adminClientFactory: () => admin,
    },
    { siteId: "site-1", slug: "new-slug" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /permission|Memorial Admin|Platform/i)
  assert.equal(admin.__sites["site-1"].slug, "old-slug")
})

test("saveMemorialBasics: platform admin can change slug on any site", async () => {
  const admin = makeAdminClient({
    initialSites: { "site-2": { slug: "old-slug" } },
  })
  const r = await saveMemorialBasicsWithDeps(
    {
      authClient: makeAuthClient({
        userId: "p1",
        platformRoles: ["platform_admin"],
      }),
      adminClientFactory: () => admin,
    },
    { siteId: "site-2", slug: "new-slug" },
  )
  assert.equal(r.ok, true)
  assert.equal(r.slugChanged, true)
  assert.equal(admin.__sites["site-2"].slug, "new-slug")
})

test("saveMemorialBasics: memorialKnownAs round-trips and is no-op on resave", async () => {
  const admin = makeAdminClient()
  const deps = {
    authClient: makeAuthClient({
      userId: "u1",
      siteRolesBySite: { "site-1": ["memorial_admin"] },
    }),
    adminClientFactory: () => admin,
  }
  const r1 = await saveMemorialBasicsWithDeps(deps, {
    siteId: "site-1",
    memorialKnownAs: "Alex",
  })
  assert.equal(r1.ok, true)
  assert.deepEqual(r1.changedKeys, ["memorial_known_as"])
  assert.equal(admin.__store["site-1"].memorial_known_as, "Alex")

  const r2 = await saveMemorialBasicsWithDeps(deps, {
    siteId: "site-1",
    memorialKnownAs: "Alex",
  })
  assert.equal(r2.ok, true)
  assert.deepEqual(r2.changedKeys, [])

  const r3 = await saveMemorialBasicsWithDeps(deps, {
    siteId: "site-1",
    memorialKnownAs: "",
  })
  assert.equal(r3.ok, true)
  assert.deepEqual(r3.changedKeys, ["memorial_known_as"])
  assert.equal(admin.__store["site-1"].memorial_known_as, "")
})

test("saveMemorialBasics: no candidates → no-op success", async () => {
  const admin = makeAdminClient()
  const r = await saveMemorialBasicsWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["memorial_admin"] },
      }),
      adminClientFactory: () => admin,
    },
    { siteId: "site-1" },
  )
  assert.equal(r.ok, true)
  assert.deepEqual(r.changedKeys, [])
  assert.equal(admin.__log.upserts.length, 0)
})

test("saveMemorialBasics: Peter parity fields round-trip cleanly", async () => {
  const admin = makeAdminClient()
  const r = await saveMemorialBasicsWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["memorial_admin"] },
      }),
      adminClientFactory: () => admin,
    },
    {
      siteId: "site-1",
      aboutImageUrl: "https://example.com/about.png",
      aboutPoemTitle: "Build Me a Son",
      aboutPoemBody: "Stanza one.\n\nStanza two.",
      aboutPoemAttribution: "General Douglas MacArthur",
      aboutFamilyNote: "Survived by family.",
      footerTributeLine: "Made with love.",
    },
  )
  assert.equal(r.ok, true)
  assert.deepEqual(
    r.changedKeys.sort(),
    [
      "about_family_note",
      "about_image_url",
      "about_poem_attribution",
      "about_poem_body",
      "about_poem_title",
      "footer_tribute_line",
    ].sort(),
  )
  assert.equal(admin.__store["site-1"].about_image_url, "https://example.com/about.png")
  assert.equal(admin.__store["site-1"].about_poem_title, "Build Me a Son")
  assert.equal(admin.__store["site-1"].about_poem_attribution, "General Douglas MacArthur")
  assert.equal(admin.__store["site-1"].about_family_note, "Survived by family.")
  assert.equal(admin.__store["site-1"].footer_tribute_line, "Made with love.")
})
