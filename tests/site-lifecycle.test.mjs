import test from "node:test"
import assert from "node:assert/strict"

import {
  cancelSoftDeleteSiteWithDeps,
  hardPurgeSiteWithDeps,
  reinstateSiteWithDeps,
  softDeleteSiteWithDeps,
  suspendSiteWithDeps,
} from "../app/platform-admin/sites/site-lifecycle.mjs"
import {
  buildExportManifest,
  cancelSiteDeletionWithDeps,
  prepareSiteExportWithDeps,
  requestSiteDeletionWithDeps,
} from "../app/admin/danger-zone/site-self-service.mjs"
import {
  SITE_DELETION_GRACE_MS,
  SITE_EXPORT_TABLES,
  SITE_SCOPED_TABLES,
} from "../lib/site-lifecycle/cascade.mjs"

// Mock auth client returning the requested userId + platform_memberships rows.
function makeAuthClient({
  userId,
  platformRoles = [],
  siteRolesBySite = {},
}) {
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
                let userMatched = userVal === userId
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

// Mock admin client that wraps a small in-memory site row.
function makeAdminClient({ site, mediaRows = [], throwOnDelete = false } = {}) {
  const log = { updates: [], deletes: [], storageRemoves: [] }
  let currentSite = site ? { ...site } : null
  return {
    __log: log,
    __getSite: () => (currentSite ? { ...currentSite } : null),
    from(table) {
      if (table === "sites") {
        return {
          select() {
            return {
              eq(_col, val) {
                return {
                  maybeSingle() {
                    if (!currentSite || currentSite.id !== val) {
                      return Promise.resolve({ data: null, error: null })
                    }
                    return Promise.resolve({ data: { ...currentSite }, error: null })
                  },
                }
              },
            }
          },
          update(payload) {
            return {
              eq(_col, val) {
                if (currentSite && currentSite.id === val) {
                  Object.assign(currentSite, payload)
                  log.updates.push({ id: val, payload })
                }
                return Promise.resolve({ error: null })
              },
            }
          },
          delete() {
            return {
              eq(_col, val) {
                if (throwOnDelete) return Promise.resolve({ error: new Error("boom") })
                if (currentSite && currentSite.id === val) {
                  log.deletes.push(val)
                  currentSite = null
                }
                return Promise.resolve({ error: null })
              },
            }
          },
        }
      }
      if (table === "media") {
        return {
          select() {
            return {
              eq() {
                return Promise.resolve({ data: mediaRows, error: null })
              },
            }
          },
        }
      }
      throw new Error(`unexpected admin table ${table}`)
    },
    storage: {
      from(_bucket) {
        return {
          async remove(paths) {
            log.storageRemoves.push(...paths)
            return { data: paths.map((name) => ({ name })), error: null }
          },
        }
      },
    },
  }
}

const baseSite = {
  id: "site-1",
  slug: "ada",
  name: "Ada's memorial",
  is_active: true,
  suspended_at: null,
  suspension_reason: null,
  suspended_by: null,
  deleted_at: null,
  scheduled_purge_at: null,
  deletion_requested_by: null,
}

// ---------- Platform-side ----------

test("suspendSite: rejects unauthenticated", async () => {
  const r = await suspendSiteWithDeps(
    {
      authClient: makeAuthClient({ userId: null }),
      adminClientFactory: () => makeAdminClient({ site: baseSite }),
    },
    { siteId: "site-1" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /signed in/i)
})

test("suspendSite: rejects non-platform caller", async () => {
  const r = await suspendSiteWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", platformRoles: [] }),
      adminClientFactory: () => makeAdminClient({ site: baseSite }),
    },
    { siteId: "site-1" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /Platform Owner or Platform Admin/)
})

test("suspendSite: success sets suspended_at and logs", async () => {
  const admin = makeAdminClient({ site: baseSite })
  const logged = []
  const r = await suspendSiteWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", platformRoles: ["platform_admin"] }),
      adminClientFactory: () => admin,
      logActivity: (p) => logged.push(p),
    },
    { siteId: "site-1", reason: "ToS violation" },
  )
  assert.equal(r.ok, true)
  assert.ok(admin.__getSite().suspended_at)
  assert.equal(admin.__getSite().suspension_reason, "ToS violation")
  assert.equal(logged[0]?.action, "site_suspended")
  assert.equal(logged[0]?.siteId, "site-1")
})

test("reinstateSite: success clears suspended_at and logs", async () => {
  const admin = makeAdminClient({
    site: { ...baseSite, suspended_at: "2026-01-01T00:00:00Z", suspension_reason: "x" },
  })
  const logged = []
  const r = await reinstateSiteWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", platformRoles: ["platform_owner"] }),
      adminClientFactory: () => admin,
      logActivity: (p) => logged.push(p),
    },
    { siteId: "site-1" },
  )
  assert.equal(r.ok, true)
  assert.equal(admin.__getSite().suspended_at, null)
  assert.equal(logged[0]?.action, "site_reinstated")
})

test("softDeleteSite: rejects mismatched slug confirmation", async () => {
  const r = await softDeleteSiteWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", platformRoles: ["platform_admin"] }),
      adminClientFactory: () => makeAdminClient({ site: baseSite }),
    },
    { siteId: "site-1", slugConfirmation: "wrong-slug" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /Slug confirmation/i)
})

test("softDeleteSite: success sets deleted_at and scheduled_purge_at", async () => {
  const admin = makeAdminClient({ site: baseSite })
  const r = await softDeleteSiteWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", platformRoles: ["platform_admin"] }),
      adminClientFactory: () => admin,
    },
    { siteId: "site-1", slugConfirmation: "ada", gracePeriodMs: 1000 },
  )
  assert.equal(r.ok, true)
  assert.ok(admin.__getSite().deleted_at)
  assert.ok(admin.__getSite().scheduled_purge_at)
})

test("hardPurgeSite: rejects when not soft-deleted", async () => {
  const r = await hardPurgeSiteWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", platformRoles: ["platform_admin"] }),
      adminClientFactory: () => makeAdminClient({ site: baseSite }),
    },
    { siteId: "site-1", slugConfirmation: "ada" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /not in soft-deleted/i)
})

test("hardPurgeSite: success deletes sites row, removes storage, logs without siteId", async () => {
  const deletedSite = {
    ...baseSite,
    deleted_at: "2026-01-01T00:00:00Z",
    scheduled_purge_at: "2026-01-08T00:00:00Z",
  }
  const admin = makeAdminClient({
    site: deletedSite,
    mediaRows: [
      { file_url: "https://x/storage/v1/object/public/memorial-media/u/file1.jpg", thumbnail_url: null },
      { file_url: null, thumbnail_url: "https://x/storage/v1/object/public/memorial-media/u/thumb.jpg" },
    ],
  })
  const logged = []
  const r = await hardPurgeSiteWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", platformRoles: ["platform_owner"] }),
      adminClientFactory: () => admin,
      logActivity: (p) => logged.push(p),
    },
    { siteId: "site-1", slugConfirmation: "ada" },
  )
  assert.equal(r.ok, true)
  assert.equal(admin.__getSite(), null, "site row should be deleted")
  assert.deepEqual(admin.__log.storageRemoves.sort(), ["u/file1.jpg", "u/thumb.jpg"].sort())
  const purgeLog = logged.find((l) => l.action === "site_hard_purged")
  assert.ok(purgeLog, "must emit site_hard_purged")
  assert.ok(!purgeLog.siteId, "siteId must be omitted so the audit row survives the cascade")
})

test("cancelSoftDeleteSite: clears deleted_at + logs", async () => {
  const deletedSite = {
    ...baseSite,
    deleted_at: "2026-01-01T00:00:00Z",
    scheduled_purge_at: "2026-01-08T00:00:00Z",
  }
  const admin = makeAdminClient({ site: deletedSite })
  const logged = []
  const r = await cancelSoftDeleteSiteWithDeps(
    {
      authClient: makeAuthClient({ userId: "u1", platformRoles: ["platform_admin"] }),
      adminClientFactory: () => admin,
      logActivity: (p) => logged.push(p),
    },
    { siteId: "site-1" },
  )
  assert.equal(r.ok, true)
  assert.equal(admin.__getSite().deleted_at, null)
  assert.equal(logged[0]?.action, "site_reinstated_from_delete")
})

// ---------- Memorial-side self-service ----------

test("requestSiteDeletion: rejects contributor (not memorial_admin)", async () => {
  const r = await requestSiteDeletionWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["contributor"] },
      }),
      adminClientFactory: () => makeAdminClient({ site: baseSite }),
    },
    {
      siteId: "site-1",
      slugConfirmation: "ada",
      attestations: { iAmTheOwner: true, understandPermanent: true, exportedIfNeeded: true },
    },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /memorial admin/i)
})

test("requestSiteDeletion: rejects when attestations missing", async () => {
  const r = await requestSiteDeletionWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["memorial_admin"] },
      }),
      adminClientFactory: () => makeAdminClient({ site: baseSite }),
    },
    {
      siteId: "site-1",
      slugConfirmation: "ada",
      attestations: { iAmTheOwner: true, understandPermanent: false, exportedIfNeeded: true },
    },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /attestations/i)
})

test("requestSiteDeletion: memorial_admin success uses 7-day default grace", async () => {
  const admin = makeAdminClient({ site: baseSite })
  const logged = []
  const before = Date.now()
  const r = await requestSiteDeletionWithDeps(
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
      slugConfirmation: "ada",
      attestations: { iAmTheOwner: true, understandPermanent: true, exportedIfNeeded: true },
    },
  )
  assert.equal(r.ok, true)
  const purge = new Date(r.scheduledPurgeAt).getTime()
  // Within ~5s of expected grace window.
  assert.ok(purge - before >= SITE_DELETION_GRACE_MS - 5000)
  assert.ok(purge - before <= SITE_DELETION_GRACE_MS + 5000)
  assert.equal(logged[0]?.action, "site_deletion_requested")
})

test("cancelSiteDeletion: rejects when site not currently deleted", async () => {
  const r = await cancelSiteDeletionWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["memorial_admin"] },
      }),
      adminClientFactory: () => makeAdminClient({ site: baseSite }),
    },
    { siteId: "site-1" },
  )
  assert.equal(r.ok, false)
  assert.match(r.error, /not currently scheduled/i)
})

test("cancelSiteDeletion: memorial_admin clears deleted_at", async () => {
  const deletedSite = {
    ...baseSite,
    deleted_at: "2026-01-01T00:00:00Z",
    scheduled_purge_at: "2026-01-08T00:00:00Z",
  }
  const admin = makeAdminClient({ site: deletedSite })
  const r = await cancelSiteDeletionWithDeps(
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
  assert.equal(admin.__getSite().deleted_at, null)
})

test("prepareSiteExport: memorial_admin can export, logs site_data_exported", async () => {
  const logged = []
  const r = await prepareSiteExportWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["memorial_admin"] },
      }),
      adminClientFactory: () => makeAdminClient({ site: baseSite }),
      logActivity: (p) => logged.push(p),
    },
    { siteId: "site-1" },
  )
  assert.equal(r.ok, true)
  assert.equal(logged[0]?.action, "site_data_exported")
})

test("prepareSiteExport: contributor cannot export", async () => {
  const r = await prepareSiteExportWithDeps(
    {
      authClient: makeAuthClient({
        userId: "u1",
        siteRolesBySite: { "site-1": ["contributor"] },
      }),
      adminClientFactory: () => makeAdminClient({ site: baseSite }),
    },
    { siteId: "site-1" },
  )
  assert.equal(r.ok, false)
})

// ---------- Cascade catalog + manifest shape ----------

test("SITE_SCOPED_TABLES contains all canonical tables", () => {
  const required = [
    "site_memberships",
    "media",
    "messages",
    "comments",
    "timeline_events",
    "timeline_event_types",
    "site_analytics",
    "hearts",
    "activity_logs",
    "email_logs",
    "site_settings",
  ]
  for (const t of required) {
    assert.ok(SITE_SCOPED_TABLES.includes(t), `missing site-scoped table: ${t}`)
  }
})

test("SITE_EXPORT_TABLES is a subset of SITE_SCOPED_TABLES", () => {
  for (const t of SITE_EXPORT_TABLES) {
    assert.ok(SITE_SCOPED_TABLES.includes(t), `export table ${t} not site-scoped`)
  }
  // Sensitive tables NOT in export.
  for (const banned of ["activity_logs", "email_logs", "site_analytics"]) {
    assert.ok(!SITE_EXPORT_TABLES.includes(banned), `export should not include ${banned}`)
  }
})

test("buildExportManifest produces stable shape", () => {
  const manifest = buildExportManifest({
    site: { id: "site-1", slug: "ada", name: "Ada" },
    generatedAt: new Date("2026-04-26T12:00:00Z"),
    caller: { userId: "u1", role: "memorial_admin" },
    tableCounts: { media: 3, messages: 5 },
    mediaCount: 3,
    totalBytes: 42,
  })
  assert.equal(manifest.kind, "ourechoes-site-export")
  assert.equal(manifest.schemaVersion, 1)
  assert.equal(manifest.site.slug, "ada")
  assert.equal(manifest.generatedAt, "2026-04-26T12:00:00.000Z")
  assert.equal(manifest.media.directory, "media/")
  assert.equal(manifest.totalBytes, 42)
  const tables = manifest.tables.map((t) => t.name)
  assert.deepEqual(tables, [...SITE_EXPORT_TABLES])
  const media = manifest.tables.find((t) => t.name === "media")
  assert.equal(media.rowCount, 3)
  assert.equal(media.file, "tables/media.ndjson")
})
