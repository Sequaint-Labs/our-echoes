import test from "node:test"
import assert from "node:assert/strict"

import {
  SITES_PAGE_SIZE,
  buildSitesHref,
  parseSitesPageState,
  resolveSitesSearchParams,
} from "../app/platform-admin/sites/query-params.mjs"

test("resolveSitesSearchParams unwraps promised params", async () => {
  const params = await resolveSitesSearchParams(
    Promise.resolve({
      q: "alex",
      status: "suspended",
      page: "3",
    }),
  )

  assert.equal(params.q, "alex")
  assert.equal(params.status, "suspended")
  assert.equal(params.page, "3")
})

test("parseSitesPageState parses search, status, and page", () => {
  const state = parseSitesPageState({
    q: "rutherford",
    status: "deleted",
    page: "4",
  })

  assert.equal(state.query, "rutherford")
  assert.equal(state.status, "deleted")
  assert.equal(state.page, 4)
})

test("parseSitesPageState clamps invalid values", () => {
  const state = parseSitesPageState({
    q: "   ",
    status: "nope",
    page: "-9",
  })

  assert.equal(state.query, "")
  assert.equal(state.status, "all")
  assert.equal(state.page, 1)
})

test("buildSitesHref omits default values", () => {
  assert.equal(
    buildSitesHref({
      query: "",
      status: "all",
      page: 1,
    }),
    "/platform-admin/sites",
  )
})

test("buildSitesHref preserves non-default state", () => {
  const href = buildSitesHref(
    {
      query: "alex",
      status: "suspended",
      page: 2,
    },
    { page: 3 },
  )

  const params = new URL(href, "http://localhost").searchParams
  assert.equal(params.get("q"), "alex")
  assert.equal(params.get("status"), "suspended")
  assert.equal(params.get("page"), "3")
})

test("buildSitesHref resets page when requested", () => {
  const href = buildSitesHref(
    {
      query: "alex",
      status: "all",
      page: 7,
    },
    { status: "active" },
    ["page"],
  )

  const params = new URL(href, "http://localhost").searchParams
  assert.equal(params.get("q"), "alex")
  assert.equal(params.get("status"), "active")
  assert.equal(params.get("page"), null)
})

test("SITES_PAGE_SIZE stays at 25", () => {
  assert.equal(SITES_PAGE_SIZE, 25)
})
