import test from "node:test"
import assert from "node:assert/strict"

import {
  DEFAULT_TIMELINE_TYPES,
  fetchTimelineEventTypesWithDeps,
  reseedTimelineEventTypesWithDeps,
} from "../lib/timeline-event-types/site-scoped-fetch.mjs"

// ---- supabase mock used by fetch tests --------------------------------------
//
// Captures the latest .eq("site_id", ...) value per query and returns rows
// from a per-site store. Supports both "primary" (slug/color/sort_order) and
// "fallback" (value/bg_color/display_order) selects via the column list.

function makeFetchClient({ store = {}, primaryError = null, fallbackError = null } = {}) {
  const calls = []
  return {
    __calls: calls,
    from(table) {
      assert.equal(table, "timeline_event_types")
      return {
        select(columns) {
          const isPrimary = columns.includes("slug")
          const state = { siteId: null, isPrimary }
          calls.push(state)
          const builder = {
            eq(col, value) {
              if (col === "site_id") state.siteId = value
              return builder
            },
            order() {
              if (isPrimary) {
                if (primaryError) return Promise.resolve({ data: null, error: primaryError })
                const rows = (store[state.siteId] ?? []).map((r, i) => ({
                  slug: r.value,
                  label: r.label,
                  color: r.bg_color,
                  sort_order: i + 1,
                }))
                return Promise.resolve({ data: rows, error: null })
              }
              if (fallbackError) return Promise.resolve({ data: null, error: fallbackError })
              const rows = (store[state.siteId] ?? []).map((r, i) => ({
                value: r.value,
                label: r.label,
                bg_color: r.bg_color,
                display_order: i + 1,
              }))
              return Promise.resolve({ data: rows, error: null })
            },
          }
          return builder
        },
      }
    },
  }
}

test("fetchTimelineEventTypesWithDeps: throws when siteId is missing", async () => {
  const supabase = makeFetchClient()
  await assert.rejects(
    () => fetchTimelineEventTypesWithDeps({ supabase, siteId: "" }),
    /siteId is required/i,
  )
  await assert.rejects(
    () => fetchTimelineEventTypesWithDeps({ supabase, siteId: null }),
    /siteId is required/i,
  )
  assert.equal(supabase.__calls.length, 0, "no queries should be issued")
})

test("fetchTimelineEventTypesWithDeps: filters by site_id and normalizes", async () => {
  const supabase = makeFetchClient({
    store: {
      "site-A": [
        { value: "birth", label: "Birth", bg_color: "#e0f2fe" },
        { value: "milestone", label: "Milestone", bg_color: "#fef3c7" },
      ],
      "site-B": [{ value: "death", label: "Death", bg_color: "#e7e5e4" }],
    },
  })
  const rows = await fetchTimelineEventTypesWithDeps({ supabase, siteId: "site-A" })
  assert.deepEqual(
    rows,
    [
      { value: "birth", label: "Birth", color: "#e0f2fe" },
      { value: "milestone", label: "Milestone", color: "#fef3c7" },
    ],
  )
  assert.equal(supabase.__calls.length, 1, "primary select satisfied the request")
  assert.equal(supabase.__calls[0].siteId, "site-A")
})

test("fetchTimelineEventTypesWithDeps: falls back when primary returns no rows", async () => {
  const supabase = makeFetchClient({
    store: {
      "site-A": [{ value: "birth", label: "Birth", bg_color: "#e0f2fe" }],
    },
    primaryError: { code: "42703", message: "column does not exist" },
  })
  const rows = await fetchTimelineEventTypesWithDeps({ supabase, siteId: "site-A" })
  assert.deepEqual(rows, [{ value: "birth", label: "Birth", color: "#e0f2fe" }])
  assert.equal(supabase.__calls.length, 2)
  assert.equal(supabase.__calls[1].siteId, "site-A")
  assert.equal(supabase.__calls[1].isPrimary, false)
})

test("fetchTimelineEventTypesWithDeps: returns [] for an empty site (does not pool other sites)", async () => {
  const supabase = makeFetchClient({
    store: {
      "site-OTHER": [{ value: "birth", label: "Birth", bg_color: "#e0f2fe" }],
    },
  })
  const rows = await fetchTimelineEventTypesWithDeps({ supabase, siteId: "site-EMPTY" })
  assert.deepEqual(rows, [])
})

// ---- admin mock used by reseed tests ----------------------------------------
//
// Stores `{ [siteId]: Map<value, row> }`. Captures upserts and select calls.

function makeReseedAdmin({ initial = {} } = {}) {
  const store = {}
  for (const [siteId, rows] of Object.entries(initial)) {
    const map = new Map()
    for (const row of rows) {
      map.set(row.value, { ...row })
    }
    store[siteId] = map
  }
  const log = { selects: [], upserts: [] }
  return {
    __store: store,
    __log: log,
    from(table) {
      assert.equal(table, "timeline_event_types")
      return {
        select() {
          const state = { siteId: null }
          log.selects.push(state)
          return {
            eq(col, value) {
              if (col === "site_id") state.siteId = value
              const map = store[state.siteId] ?? new Map()
              return Promise.resolve({
                data: [...map.values()].map((row) => ({ value: row.value })),
                error: null,
              })
            },
          }
        },
        upsert(rows) {
          log.upserts.push(rows.map((r) => ({ ...r })))
          for (const row of rows) {
            const siteId = row.site_id
            store[siteId] = store[siteId] ?? new Map()
            if (!store[siteId].has(row.value)) {
              store[siteId].set(row.value, { ...row })
            }
          }
          return Promise.resolve({ error: null })
        },
      }
    },
  }
}

test("reseedTimelineEventTypesWithDeps: inserts all defaults for an empty site", async () => {
  const admin = makeReseedAdmin()
  const result = await reseedTimelineEventTypesWithDeps({
    admin,
    defaults: DEFAULT_TIMELINE_TYPES,
    sites: [{ id: "site-A", slug: "alpha" }],
  })
  assert.equal(result.length, 1)
  assert.equal(result[0].siteId, "site-A")
  assert.equal(result[0].inserted, DEFAULT_TIMELINE_TYPES.length)
  assert.equal(result[0].skipped, 0)
  assert.equal(admin.__log.upserts.length, 1)
  assert.equal(admin.__store["site-A"].size, DEFAULT_TIMELINE_TYPES.length)
})

test("reseedTimelineEventTypesWithDeps: only inserts missing types (idempotent)", async () => {
  const admin = makeReseedAdmin({
    initial: {
      "site-A": [
        { value: "birth", label: "Birth", site_id: "site-A" },
      ],
    },
  })
  const result = await reseedTimelineEventTypesWithDeps({
    admin,
    defaults: DEFAULT_TIMELINE_TYPES,
    sites: [{ id: "site-A", slug: "alpha" }],
  })
  assert.equal(result[0].inserted, DEFAULT_TIMELINE_TYPES.length - 1)
  assert.equal(result[0].skipped, 1)
  assert.equal(admin.__log.upserts.length, 1)
  const upsertedValues = admin.__log.upserts[0].map((r) => r.value).sort()
  const expectedMissing = DEFAULT_TIMELINE_TYPES
    .map((d) => d.value)
    .filter((v) => v !== "birth")
    .sort()
  assert.deepEqual(upsertedValues, expectedMissing)
  assert.equal(admin.__store["site-A"].size, DEFAULT_TIMELINE_TYPES.length)
})

test("reseedTimelineEventTypesWithDeps: no-op when site already has every default", async () => {
  const admin = makeReseedAdmin({
    initial: {
      "site-A": DEFAULT_TIMELINE_TYPES.map((d) => ({ value: d.value, label: d.label, site_id: "site-A" })),
    },
  })
  const result = await reseedTimelineEventTypesWithDeps({
    admin,
    defaults: DEFAULT_TIMELINE_TYPES,
    sites: [{ id: "site-A", slug: "alpha" }],
  })
  assert.equal(result[0].inserted, 0)
  assert.equal(result[0].skipped, DEFAULT_TIMELINE_TYPES.length)
  assert.equal(admin.__log.upserts.length, 0, "should not call upsert when nothing is missing")
})

test("reseedTimelineEventTypesWithDeps: scopes per site (no cross-pollination)", async () => {
  const admin = makeReseedAdmin({
    initial: {
      "site-A": [{ value: "birth", label: "Birth", site_id: "site-A" }],
    },
  })
  const result = await reseedTimelineEventTypesWithDeps({
    admin,
    defaults: DEFAULT_TIMELINE_TYPES,
    sites: [
      { id: "site-A", slug: "alpha" },
      { id: "site-B", slug: "beta" },
    ],
  })
  assert.equal(result.length, 2)
  const a = result.find((r) => r.siteId === "site-A")
  const b = result.find((r) => r.siteId === "site-B")
  assert.equal(a.inserted, DEFAULT_TIMELINE_TYPES.length - 1)
  assert.equal(b.inserted, DEFAULT_TIMELINE_TYPES.length)
  assert.equal(admin.__store["site-A"].size, DEFAULT_TIMELINE_TYPES.length)
  assert.equal(admin.__store["site-B"].size, DEFAULT_TIMELINE_TYPES.length)
  for (const row of admin.__store["site-A"].values()) {
    assert.equal(row.site_id, "site-A")
  }
  for (const row of admin.__store["site-B"].values()) {
    assert.equal(row.site_id, "site-B")
  }
})
