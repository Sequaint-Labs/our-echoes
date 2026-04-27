import test from "node:test"
import assert from "node:assert/strict"
import {
  SUPPORTED_DONATION_WEBHOOK_EVENTS,
  decideRefundStatus,
  processStripeDonationEvent,
} from "../lib/donations/webhook-processing.mjs"
import {
  NonRetryableWebhookError,
  buildWebhookFailureUpdate,
} from "../lib/donations/donation-workflow.mjs"

// In-memory Supabase admin client double. Tracks the donation_intents and
// donation_receipts tables so tests can assert outcomes per event.
function makeFakeAdmin({ intents = [], receipts = [] } = {}) {
  const state = {
    intents: intents.map((row) => ({ ...row })),
    receipts: receipts.map((row) => ({ ...row })),
    receiptUpserts: 0,
  }

  function intentSelectQuery(filterField) {
    return {
      _filterField: filterField,
      _filterValue: null,
      eq(field, value) {
        assert.equal(field, this._filterField)
        this._filterValue = value
        return this
      },
      maybeSingle() {
        const found = state.intents.find(
          (row) => row[this._filterField] === this._filterValue,
        )
        return Promise.resolve({ data: found ?? null, error: null })
      },
    }
  }

  return {
    state,
    from(table) {
      if (table === "donation_intents") {
        return {
          select() {
            return {
              eq(field, value) {
                const q = intentSelectQuery(field)
                q._filterValue = value
                return q
              },
            }
          },
          update(patch) {
            return {
              eq(field, value) {
                const target = state.intents.find((row) => row[field] === value)
                if (target) Object.assign(target, patch)
                return Promise.resolve({ data: null, error: null })
              },
            }
          },
        }
      }
      if (table === "donation_receipts") {
        return {
          upsert(payload, options) {
            assert.equal(options?.onConflict, "donation_intent_id")
            state.receiptUpserts += 1
            const idx = state.receipts.findIndex(
              (row) => row.donation_intent_id === payload.donation_intent_id,
            )
            if (idx >= 0) {
              state.receipts[idx] = { ...state.receipts[idx], ...payload }
            } else {
              state.receipts.push({ ...payload })
            }
            return Promise.resolve({ data: null, error: null })
          },
          select() {
            const q = {
              _filterField: null,
              _filterValue: null,
              eq(field, value) {
                q._filterField = field
                q._filterValue = value
                return q
              },
              maybeSingle() {
                const found = state.receipts.find(
                  (row) => row[q._filterField] === q._filterValue,
                )
                return Promise.resolve({ data: found ?? null, error: null })
              },
            }
            return q
          },
          update(patch) {
            return {
              eq(field, value) {
                const target = state.receipts.find((row) => row[field] === value)
                if (target) Object.assign(target, patch)
                return Promise.resolve({ data: null, error: null })
              },
            }
          },
        }
      }
      throw new Error(`Unexpected table: ${table}`)
    },
  }
}

function checkoutCompletedEvent({
  eventId = "evt_1",
  intentId = "intent-1",
  sessionId = "cs_1",
  amountTotal = 2500,
  currency = "eur",
  paymentIntent = "pi_1",
  email = "ada@example.com",
} = {}) {
  return {
    id: eventId,
    type: "checkout.session.completed",
    data: {
      object: {
        id: sessionId,
        metadata: { donation_intent_id: intentId, site_id: "site-1", site_slug: "legacy" },
        amount_total: amountTotal,
        currency,
        payment_status: "paid",
        payment_intent: paymentIntent,
        customer_details: { email },
      },
    },
  }
}

function paymentFailedEvent({
  eventId = "evt_fail",
  intentId = "intent-1",
  paymentIntent = "pi_1",
  code = "card_declined",
  message = "Your card was declined.",
} = {}) {
  return {
    id: eventId,
    type: "payment_intent.payment_failed",
    data: {
      object: {
        id: paymentIntent,
        metadata: { donation_intent_id: intentId },
        last_payment_error: { code, message },
      },
    },
  }
}

test("SUPPORTED_DONATION_WEBHOOK_EVENTS covers required Stripe event types", () => {
  for (const t of [
    "checkout.session.completed",
    "checkout.session.async_payment_succeeded",
    "payment_intent.payment_failed",
  ]) {
    assert.ok(SUPPORTED_DONATION_WEBHOOK_EVENTS.has(t), `missing ${t}`)
  }
})

test("processStripeDonationEvent flips intent to succeeded and writes a receipt on checkout.session.completed", async () => {
  const admin = makeFakeAdmin({
    intents: [
      {
        id: "intent-1",
        site_id: "site-1",
        amount_cents: 2500,
        currency: "eur",
        donor_email: "ada@example.com",
        status: "pending",
        stripe_checkout_session_id: null,
        stripe_payment_intent_id: null,
      },
    ],
  })
  const activityCalls = []
  await processStripeDonationEvent(
    { admin, logActivity: async (params) => activityCalls.push(params) },
    checkoutCompletedEvent(),
  )

  const intent = admin.state.intents[0]
  assert.equal(intent.status, "succeeded")
  assert.equal(intent.stripe_checkout_session_id, "cs_1")
  assert.equal(intent.stripe_payment_intent_id, "pi_1")

  assert.equal(admin.state.receipts.length, 1)
  assert.equal(admin.state.receipts[0].donation_intent_id, "intent-1")
  assert.equal(admin.state.receipts[0].amount_cents, 2500)
  assert.equal(admin.state.receipts[0].currency, "eur")

  assert.equal(activityCalls.length, 1)
  assert.equal(activityCalls[0].action, "donation_succeeded")
  // Activity payload must NOT leak donor PII (email/name).
  assert.ok(!("donor_email" in activityCalls[0].details))
  assert.ok(!("donor_name" in activityCalls[0].details))
  assert.equal(activityCalls[0].details.amount_cents, 2500)
  assert.equal(activityCalls[0].details.currency, "eur")
})

test("processStripeDonationEvent is idempotent: re-processing the same completion event re-upserts without duplicating receipts", async () => {
  const admin = makeFakeAdmin({
    intents: [
      {
        id: "intent-1",
        site_id: "site-1",
        amount_cents: 2500,
        currency: "eur",
        donor_email: "ada@example.com",
        status: "pending",
        stripe_checkout_session_id: null,
        stripe_payment_intent_id: null,
      },
    ],
  })
  const event = checkoutCompletedEvent()
  await processStripeDonationEvent({ admin }, event)
  await processStripeDonationEvent({ admin }, event)

  assert.equal(admin.state.receipts.length, 1, "receipt row should not duplicate")
  assert.equal(admin.state.receiptUpserts, 2, "upsert is called both times")
})

test("processStripeDonationEvent throws NonRetryableWebhookError when intent is not found", async () => {
  const admin = makeFakeAdmin({ intents: [] })
  await assert.rejects(
    processStripeDonationEvent({ admin }, checkoutCompletedEvent({ intentId: "missing" })),
    (err) => err instanceof NonRetryableWebhookError,
  )
})

test("processStripeDonationEvent flips intent to failed on payment_intent.payment_failed", async () => {
  const admin = makeFakeAdmin({
    intents: [
      {
        id: "intent-1",
        site_id: "site-1",
        amount_cents: 2500,
        currency: "eur",
        donor_email: null,
        status: "pending",
        stripe_checkout_session_id: "cs_1",
        stripe_payment_intent_id: "pi_1",
      },
    ],
  })
  const result = await processStripeDonationEvent({ admin }, paymentFailedEvent())
  assert.equal(result.processed, true)
  const intent = admin.state.intents[0]
  assert.equal(intent.status, "failed")
  assert.equal(intent.failure_code, "card_declined")
  assert.equal(intent.failure_message, "Your card was declined.")
  assert.equal(admin.state.receipts.length, 0, "no receipt should be written on failure")
})

test("processStripeDonationEvent ignores unrelated event types", async () => {
  const admin = makeFakeAdmin({ intents: [] })
  const result = await processStripeDonationEvent(
    { admin },
    { id: "evt_x", type: "customer.created", data: { object: {} } },
  )
  assert.equal(result.processed, false)
  assert.equal(result.ignored, true)
})

test("buildWebhookFailureUpdate marks NonRetryableWebhookError as non-retryable", () => {
  const patch = buildWebhookFailureUpdate(
    new NonRetryableWebhookError("intent missing"),
    "2026-04-26T10:00:00.000Z",
  )
  assert.equal(patch.processing_state, "non_retryable_error")
})

// Signature verification path: the webhook route hands raw body + signature to
// stripe.webhooks.constructEvent before calling our processor. Asserting that
// signal here keeps a regression net around the App-Router-specific `await
// request.text()` requirement.
function chargeRefundedEvent({
  eventId = "evt_refund",
  chargeId = "ch_1",
  paymentIntent = "pi_1",
  amount = 1000,
  amountRefunded = 1000,
  reason = "requested_by_customer",
} = {}) {
  return {
    id: eventId,
    type: "charge.refunded",
    data: {
      object: {
        id: chargeId,
        payment_intent: paymentIntent,
        amount,
        amount_refunded: amountRefunded,
        refunds: { data: [{ amount: amountRefunded, reason }] },
      },
    },
  }
}

function refundUpdatedEvent({
  eventId = "evt_refund_updated",
  paymentIntent = "pi_1",
  chargeId = "ch_1",
  status = "failed",
  amount = 1000,
} = {}) {
  return {
    id: eventId,
    type: "refund.updated",
    data: {
      object: {
        payment_intent: paymentIntent,
        charge: chargeId,
        status,
        amount,
      },
    },
  }
}

test("decideRefundStatus returns null/partial/full as expected", () => {
  assert.equal(decideRefundStatus(1000, 0), null)
  assert.equal(decideRefundStatus(1000, 400), "partial")
  assert.equal(decideRefundStatus(1000, 1000), "full")
  // Treat refunded > amount as full (defensive against rounding).
  assert.equal(decideRefundStatus(1000, 1500), "full")
  // Non-numeric / negative inputs are treated as zero.
  assert.equal(decideRefundStatus(1000, -10), null)
  assert.equal(decideRefundStatus(NaN, 100), "partial")
  assert.equal(decideRefundStatus(0, 100), "partial")
})

test("SUPPORTED_DONATION_WEBHOOK_EVENTS includes refund event types", () => {
  for (const t of ["charge.refunded", "refund.updated"]) {
    assert.ok(SUPPORTED_DONATION_WEBHOOK_EVENTS.has(t), `missing ${t}`)
  }
})

test("processStripeDonationEvent on charge.refunded marks receipt as fully refunded", async () => {
  const admin = makeFakeAdmin({
    receipts: [
      {
        id: "rec-1",
        site_id: "site-1",
        donation_intent_id: "intent-1",
        amount_cents: 1000,
        currency: "eur",
        stripe_payment_intent_id: "pi_1",
        stripe_charge_id: null,
        refunded_amount: null,
        refund_status: null,
      },
    ],
  })
  const activityCalls = []
  const result = await processStripeDonationEvent(
    { admin, logActivity: async (params) => activityCalls.push(params) },
    chargeRefundedEvent({ amount: 1000, amountRefunded: 1000 }),
  )
  assert.equal(result.processed, true)
  const receipt = admin.state.receipts[0]
  assert.equal(receipt.refund_status, "full")
  assert.equal(receipt.refunded_amount, 1000)
  assert.equal(receipt.refund_reason, "requested_by_customer")
  assert.equal(receipt.stripe_charge_id, "ch_1")
  assert.ok(receipt.refunded_at)

  assert.equal(activityCalls.length, 1)
  assert.equal(activityCalls[0].action, "donation_refunded")
  assert.ok(!("donor_email" in activityCalls[0].details))
  assert.equal(activityCalls[0].details.refund_status, "full")
  assert.equal(activityCalls[0].details.refunded_amount_cents, 1000)
})

test("processStripeDonationEvent on partial charge.refunded records partial status", async () => {
  const admin = makeFakeAdmin({
    receipts: [
      {
        id: "rec-1",
        site_id: "site-1",
        donation_intent_id: "intent-1",
        amount_cents: 1000,
        currency: "eur",
        stripe_payment_intent_id: "pi_1",
        stripe_charge_id: null,
        refunded_amount: null,
        refund_status: null,
      },
    ],
  })
  await processStripeDonationEvent(
    { admin },
    chargeRefundedEvent({ amount: 1000, amountRefunded: 400 }),
  )
  const receipt = admin.state.receipts[0]
  assert.equal(receipt.refund_status, "partial")
  assert.equal(receipt.refunded_amount, 400)
})

test("processStripeDonationEvent on charge.refunded is a no-op when receipt is missing (race with checkout.session.completed)", async () => {
  const admin = makeFakeAdmin({ receipts: [] })
  const result = await processStripeDonationEvent(
    { admin },
    chargeRefundedEvent(),
  )
  assert.equal(result.processed, true)
  assert.equal(admin.state.receipts.length, 0)
})

test("processStripeDonationEvent on refund.updated rolls refund state back when refund fails", async () => {
  const admin = makeFakeAdmin({
    receipts: [
      {
        id: "rec-1",
        site_id: "site-1",
        donation_intent_id: "intent-1",
        amount_cents: 1000,
        currency: "eur",
        stripe_payment_intent_id: "pi_1",
        stripe_charge_id: "ch_1",
        refunded_amount: 1000,
        refund_status: "full",
        refunded_at: "2026-04-26T00:00:00.000Z",
        refund_reason: "requested_by_customer",
      },
    ],
  })
  await processStripeDonationEvent(
    { admin },
    refundUpdatedEvent({ status: "failed", amount: 1000 }),
  )
  const receipt = admin.state.receipts[0]
  assert.equal(receipt.refund_status, null)
  assert.equal(receipt.refunded_amount, null)
  assert.equal(receipt.refunded_at, null)
})

test("Stripe webhook signature verification is implemented via constructEvent on raw body", async () => {
  const fs = await import("node:fs/promises")
  const source = await fs.readFile(
    new URL("../app/api/stripe/webhooks/route.ts", import.meta.url),
    "utf8",
  )
  assert.match(source, /await request\.text\(\)/)
  assert.match(source, /webhooks\.constructEvent\(/)
  assert.match(source, /missing_signature/)
})
