import test from "node:test"
import assert from "node:assert/strict"

import {
  summarizeDonationRows,
  summarizeRefundRows,
  buildFunnelKpisFromSummaries,
} from "../lib/donations/funnel-math.mjs"

test("summarizeDonationRows excludes test donations by default", () => {
  const rows = [
    { amount_cents: 1000, status: "succeeded", currency: "eur", is_test: false },
    { amount_cents: 2000, status: "succeeded", currency: "eur", is_test: true },
    { amount_cents: 3000, status: "pending", currency: "eur", is_test: false },
  ]

  const any = summarizeDonationRows(rows, "any", false)
  const succeeded = summarizeDonationRows(rows, "succeeded", false)

  assert.equal(any.count, 2)
  assert.equal(succeeded.count, 1)
  assert.equal(succeeded.sumCents, 1000)
})

test("summarizeDonationRows can include test donations when requested", () => {
  const rows = [
    { amount_cents: 1000, status: "succeeded", currency: "eur", is_test: false },
    { amount_cents: 2000, status: "succeeded", currency: "eur", is_test: true },
  ]

  const succeeded = summarizeDonationRows(rows, "succeeded", true)
  assert.equal(succeeded.count, 2)
  assert.equal(succeeded.sumCents, 3000)
})

test("summarizeRefundRows excludes test refunds by default", () => {
  const rows = [
    { refunded_amount: 500, refund_status: "partial", currency: "eur", is_test: false },
    { refunded_amount: 700, refund_status: "full", currency: "eur", is_test: true },
  ]
  const result = summarizeRefundRows(rows, false)
  assert.equal(result.count, 1)
  assert.equal(result.refundedSumCents, 500)
})

test("summarizeRefundRows can include test refunds when requested", () => {
  const rows = [
    { refunded_amount: 500, refund_status: "partial", currency: "eur", is_test: false },
    { refunded_amount: 700, refund_status: "full", currency: "eur", is_test: true },
  ]
  const result = summarizeRefundRows(rows, true)
  assert.equal(result.count, 2)
  assert.equal(result.refundedSumCents, 1200)
})

test("buildFunnelKpisFromSummaries computes conversion and net raised", () => {
  const kpis = buildFunnelKpisFromSummaries({
    pageViews: 10,
    started: { count: 4, sumCents: 0 },
    succeeded: { count: 2, sumCents: 5000 },
    refunds: { count: 1, refundedSumCents: 600 },
  })

  assert.equal(kpis.pageViews, 10)
  assert.equal(kpis.donationsStarted, 4)
  assert.equal(kpis.donationsSucceeded, 2)
  assert.equal(kpis.startedToSucceededPct, 50)
  assert.equal(kpis.totalRaisedEurCents, 4400)
  assert.equal(kpis.refundedCount, 1)
  assert.equal(kpis.refundedRatePct, 50)
})
