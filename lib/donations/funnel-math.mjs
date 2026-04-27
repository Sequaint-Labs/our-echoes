function isFlaggedTestDonation(flag) {
  return flag === true
}

export function summarizeDonationRows(rows, status, includeTestDonations) {
  let count = 0
  let sumCents = 0
  for (const row of rows) {
    if (!includeTestDonations && isFlaggedTestDonation(row.is_test)) continue
    if (status === "succeeded") {
      if (row.status !== "succeeded") continue
      count += 1
      if ((row.currency ?? "eur").toLowerCase() === "eur") sumCents += row.amount_cents
      continue
    }
    count += 1
  }
  return { count, sumCents }
}

export function summarizeRefundRows(rows, includeTestDonations) {
  let count = 0
  let refundedSumCents = 0
  for (const row of rows) {
    if (!row.refund_status) continue
    if (!includeTestDonations && isFlaggedTestDonation(row.is_test)) continue
    count += 1
    if ((row.currency ?? "eur").toLowerCase() === "eur" && row.refunded_amount) {
      refundedSumCents += Number(row.refunded_amount) || 0
    }
  }
  return { count, refundedSumCents }
}

export function buildFunnelKpisFromSummaries(input) {
  const { pageViews, started, succeeded, refunds } = input
  const startedToSucceededPct =
    started.count > 0 ? Math.round((succeeded.count / started.count) * 1000) / 10 : null
  const totalRaisedEurCents = Math.max(0, succeeded.sumCents - refunds.refundedSumCents)
  const refundedRatePct =
    succeeded.count > 0 ? Math.round((refunds.count / succeeded.count) * 1000) / 10 : null
  return {
    pageViews,
    donationsStarted: started.count,
    donationsSucceeded: succeeded.count,
    totalRaisedEurCents,
    startedToSucceededPct,
    refundedCount: refunds.count,
    refundedAmountEurCents: refunds.refundedSumCents,
    refundedRatePct,
  }
}
