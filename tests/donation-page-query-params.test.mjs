import test from "node:test"
import assert from "node:assert/strict"

import {
  buildDonationsHref,
  parseDonationsPageState,
  parseShowTestDonations,
  resolveDonationsSearchParams,
} from "../app/platform-admin/donations/query-params.mjs"

test("parseShowTestDonations accepts supported truthy values", () => {
  assert.equal(parseShowTestDonations("1"), true)
  assert.equal(parseShowTestDonations("true"), true)
  assert.equal(parseShowTestDonations(["1"]), true)
})

test("parseShowTestDonations defaults to false", () => {
  assert.equal(parseShowTestDonations(undefined), false)
  assert.equal(parseShowTestDonations("0"), false)
  assert.equal(parseShowTestDonations("false"), false)
})

test("resolveDonationsSearchParams unwraps promised params", async () => {
  const params = await resolveDonationsSearchParams(
    Promise.resolve({
      range: "30d",
      show_tests: "1",
      pv_page: "2",
    }),
  )

  assert.equal(params.range, "30d")
  assert.equal(params.show_tests, "1")
  assert.equal(params.pv_page, "2")
})

test("parseDonationsPageState reads page range, pagination, and stage filters", () => {
  const state = parseDonationsPageState({
    range: "90d",
    show_tests: "1",
    pv_page: "3",
    s_page: "4",
    ok_page: "5",
    pv_filter: "anonymous",
    s_status: "requires_action",
    ok_status: "refunded",
  })

  assert.equal(state.range, "90d")
  assert.equal(state.showTests, true)
  assert.equal(state.pvPage, 3)
  assert.equal(state.startedPage, 4)
  assert.equal(state.succeededPage, 5)
  assert.equal(state.pvFilter, "anonymous")
  assert.equal(state.startedStatus, "requires_action")
  assert.equal(state.succeededStatus, "refunded")
})

test("buildDonationsHref preserves unrelated stage state", () => {
  const href = buildDonationsHref(
    {
      range: "30d",
      showTests: true,
      pvPage: 2,
      startedPage: 3,
      succeededPage: 4,
      pvFilter: "authenticated",
      startedStatus: "processing",
      succeededStatus: "receipt_failed",
    },
    { startedPage: 5 },
  )

  const params = new URL(href, "http://localhost").searchParams
  assert.equal(params.get("range"), "30d")
  assert.equal(params.get("show_tests"), "1")
  assert.equal(params.get("pv_page"), "2")
  assert.equal(params.get("s_page"), "5")
  assert.equal(params.get("ok_page"), "4")
  assert.equal(params.get("pv_filter"), "authenticated")
  assert.equal(params.get("s_status"), "processing")
  assert.equal(params.get("ok_status"), "receipt_failed")
})

test("buildDonationsHref can reset only selected page", () => {
  const href = buildDonationsHref(
    {
      range: "7d",
      showTests: false,
      pvPage: 3,
      startedPage: 2,
      succeededPage: 6,
      pvFilter: "all",
      startedStatus: "all",
      succeededStatus: "all",
    },
    { startedStatus: "succeeded" },
    ["startedPage"],
  )

  const params = new URL(href, "http://localhost").searchParams
  assert.equal(params.get("range"), "7d")
  assert.equal(params.get("pv_page"), "3")
  assert.equal(params.get("s_page"), null)
  assert.equal(params.get("ok_page"), "6")
  assert.equal(params.get("s_status"), "succeeded")
})
