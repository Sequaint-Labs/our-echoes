import test from "node:test"
import assert from "node:assert/strict"

import {
  isAnalyticsConsentGranted,
  shouldTrackDonationSucceeded,
} from "../lib/analytics/donation-success-tracker.ts"

test("isAnalyticsConsentGranted only allows explicit analytics consent", () => {
  assert.equal(isAnalyticsConsentGranted(null), false)
  assert.equal(
    isAnalyticsConsentGranted({
      v: 1,
      ts: Date.now(),
      analytics: false,
      marketing: true,
    }),
    false,
  )
  assert.equal(
    isAnalyticsConsentGranted({
      v: 1,
      ts: Date.now(),
      analytics: true,
      marketing: false,
    }),
    true,
  )
})

test("shouldTrackDonationSucceeded gates by paid status, consent, and dedupe", () => {
  const baseInput = {
    paymentStatus: "paid",
    sessionId: "cs_test_123",
    storedConsent: {
      v: 1,
      ts: Date.now(),
      analytics: true,
      marketing: false,
    },
    alreadyTracked: false,
  }

  assert.equal(shouldTrackDonationSucceeded(baseInput), true)
  assert.equal(
    shouldTrackDonationSucceeded({
      ...baseInput,
      storedConsent: { ...baseInput.storedConsent, analytics: false },
    }),
    false,
  )
  assert.equal(
    shouldTrackDonationSucceeded({
      ...baseInput,
      paymentStatus: "open",
    }),
    false,
  )
  assert.equal(
    shouldTrackDonationSucceeded({
      ...baseInput,
      sessionId: "",
    }),
    false,
  )
  assert.equal(
    shouldTrackDonationSucceeded({
      ...baseInput,
      alreadyTracked: true,
    }),
    false,
  )
})
