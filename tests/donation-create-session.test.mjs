import test from "node:test"
import assert from "node:assert/strict"
import {
  createDonationCheckoutSession,
  validateDonationCheckoutInput,
} from "../lib/donations/checkout.mjs"

function makeInsertResult(data, error = null) {
  return Promise.resolve({ data, error })
}

function makeFakeAdmin({ insertId = "intent-1", insertError = null, captureUpdates } = {}) {
  const updates = []
  if (captureUpdates) captureUpdates.value = updates
  return {
    from(table) {
      assert.equal(table, "donation_intents")
      return {
        insert(payload) {
          this._lastInsert = payload
          return {
            select() {
              return {
                single: () =>
                  makeInsertResult(insertError ? null : { id: insertId }, insertError),
              }
            },
          }
        },
        update(patch) {
          updates.push(patch)
          return {
            eq: () => Promise.resolve({ data: null, error: null }),
          }
        },
      }
    },
  }
}

function makeFakeStripe({ sessionId = "cs_test_123", url = "https://stripe.example/checkout", paymentIntent = null, capture, throwError } = {}) {
  return {
    checkout: {
      sessions: {
        create(args) {
          if (capture) capture.value = args
          if (throwError) throw throwError
          return Promise.resolve({ id: sessionId, url, payment_intent: paymentIntent })
        },
      },
    },
  }
}

test("validateDonationCheckoutInput rejects missing amount", () => {
  const result = validateDonationCheckoutInput({})
  assert.equal(result.ok, false)
  assert.equal(result.error, "invalid_amount")
  assert.equal(result.status, 400)
})

test("validateDonationCheckoutInput rejects amount below the €1 floor", () => {
  const result = validateDonationCheckoutInput({ amountCents: 99 })
  assert.equal(result.ok, false)
  assert.equal(result.error, "invalid_amount")
})

test("validateDonationCheckoutInput rejects amount above the €50,000 ceiling", () => {
  const result = validateDonationCheckoutInput({ amountCents: 5_000_001 })
  assert.equal(result.ok, false)
})

test("validateDonationCheckoutInput rejects non-integer amounts", () => {
  const result = validateDonationCheckoutInput({ amountCents: 12.5 })
  assert.equal(result.ok, false)
})

test("validateDonationCheckoutInput accepts a custom amount and returns EUR", () => {
  const result = validateDonationCheckoutInput({ amountCents: 1500 })
  assert.equal(result.ok, true)
  assert.equal(result.value.amountCents, 1500)
  assert.equal(result.value.currency, "eur")
})

test("validateDonationCheckoutInput normalizes optional donor metadata", () => {
  const result = validateDonationCheckoutInput({
    amountCents: 2500,
    donorName: "  Ada Lovelace  ",
    donorEmail: "ADA@example.com",
    message: " in memory of Charles ",
  })
  assert.equal(result.ok, true)
  assert.equal(result.value.donorName, "Ada Lovelace")
  assert.equal(result.value.donorEmail, "ada@example.com")
  assert.equal(result.value.donorMessage, "in memory of Charles")
})

test("validateDonationCheckoutInput drops malformed emails", () => {
  const result = validateDonationCheckoutInput({ amountCents: 500, donorEmail: "not-an-email" })
  assert.equal(result.ok, true)
  assert.equal(result.value.donorEmail, null)
})

test("createDonationCheckoutSession threads donor metadata into Stripe and uses EUR price_data", async () => {
  const stripeCapture = {}
  const updateCapture = {}
  const admin = makeFakeAdmin({ insertId: "intent-abc", captureUpdates: updateCapture })
  const stripe = makeFakeStripe({ capture: stripeCapture, paymentIntent: "pi_123" })

  const result = await createDonationCheckoutSession({
    admin,
    stripe,
    siteId: "site-1",
    siteSlug: "legacy",
    baseUrl: "https://www.ourechoes.org",
    input: {
      amountCents: 2500,
      currency: "eur",
      donorName: "Ada Lovelace",
      donorEmail: "ada@example.com",
      donorMessage: "In memory of Charles",
      successUrl: null,
      cancelUrl: null,
    },
  })

  assert.equal(result.donationIntentId, "intent-abc")
  assert.equal(result.sessionId, "cs_test_123")
  assert.equal(result.url, "https://stripe.example/checkout")

  const stripeArgs = stripeCapture.value
  assert.equal(stripeArgs.mode, "payment")
  assert.equal(stripeArgs.customer_email, "ada@example.com")
  assert.equal(stripeArgs.line_items.length, 1)
  assert.equal(stripeArgs.line_items[0].quantity, 1)
  assert.equal(stripeArgs.line_items[0].price_data.currency, "eur")
  assert.equal(stripeArgs.line_items[0].price_data.unit_amount, 2500)
  assert.equal(stripeArgs.line_items[0].price_data.product_data.name, "Donation to OurEchoes.org")
  assert.equal(stripeArgs.metadata.donation_intent_id, "intent-abc")
  assert.equal(stripeArgs.metadata.donor_name, "Ada Lovelace")
  assert.equal(stripeArgs.metadata.donor_message, "In memory of Charles")
  assert.equal(stripeArgs.metadata.site_slug, "legacy")
  assert.equal(stripeArgs.success_url, "https://www.ourechoes.org/support/thanks?session_id={CHECKOUT_SESSION_ID}")
  assert.equal(stripeArgs.cancel_url, "https://www.ourechoes.org/support")

  // Pending update happens after Stripe responds.
  const pendingUpdate = updateCapture.value.find((u) => u.status === "pending")
  assert.ok(pendingUpdate, "expected a pending status update")
  assert.equal(pendingUpdate.stripe_checkout_session_id, "cs_test_123")
  assert.equal(pendingUpdate.stripe_payment_intent_id, "pi_123")
})

test("createDonationCheckoutSession marks intent failed when Stripe throws", async () => {
  const updateCapture = {}
  const admin = makeFakeAdmin({ insertId: "intent-fail", captureUpdates: updateCapture })
  const stripe = makeFakeStripe({ throwError: new Error("Stripe down") })

  await assert.rejects(
    createDonationCheckoutSession({
      admin,
      stripe,
      siteId: "site-1",
      siteSlug: "legacy",
      baseUrl: "https://example.com",
      input: {
        amountCents: 1000,
        currency: "eur",
        donorName: null,
        donorEmail: null,
        donorMessage: null,
        successUrl: null,
        cancelUrl: null,
      },
    }),
    /Stripe down/,
  )

  const failedUpdate = updateCapture.value.find((u) => u.status === "failed")
  assert.ok(failedUpdate, "expected a failed status update on Stripe error")
  assert.equal(failedUpdate.failure_code, "checkout_session_create_failed")
})
