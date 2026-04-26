import test from "node:test"
import assert from "node:assert/strict"
import {
  NonRetryableWebhookError,
  buildWebhookFailureUpdate,
  buildWebhookProcessingUpdate,
  buildWebhookSuccessUpdate,
  normalizeCurrency,
  normalizeDonationAmountCents,
  normalizeOptionalText,
} from "../lib/donations/donation-workflow.mjs"

test("normalizeDonationAmountCents accepts bounded integer amounts", () => {
  assert.equal(normalizeDonationAmountCents(100), 100)
  assert.equal(normalizeDonationAmountCents("2500"), 2500)
  assert.equal(normalizeDonationAmountCents(99), null)
  assert.equal(normalizeDonationAmountCents("12.5"), null)
})

test("normalizeCurrency keeps valid codes and defaults invalid input", () => {
  assert.equal(normalizeCurrency("USD"), "usd")
  assert.equal(normalizeCurrency("zar"), "zar")
  assert.equal(normalizeCurrency("us"), "eur")
  assert.equal(normalizeCurrency(""), "eur")
})

test("normalizeOptionalText trims and truncates", () => {
  assert.equal(normalizeOptionalText("  hello  ", 10), "hello")
  assert.equal(normalizeOptionalText(""), null)
  assert.equal(normalizeOptionalText("abcdef", 3), "abc")
})

test("buildWebhookProcessingUpdate increments attempts", () => {
  const patch = buildWebhookProcessingUpdate(2, "2026-04-26T01:00:00.000Z")
  assert.equal(patch.processing_state, "processing")
  assert.equal(patch.attempts, 3)
  assert.equal(patch.last_error, null)
  assert.equal(patch.last_processed_at, null)
})

test("buildWebhookSuccessUpdate marks processed state", () => {
  const patch = buildWebhookSuccessUpdate("2026-04-26T01:00:00.000Z")
  assert.equal(patch.processing_state, "processed")
  assert.equal(patch.last_error, null)
  assert.equal(patch.last_processed_at, "2026-04-26T01:00:00.000Z")
})

test("buildWebhookFailureUpdate distinguishes retryability", () => {
  const retryable = buildWebhookFailureUpdate(new Error("Temporary issue"), "2026-04-26T01:00:00.000Z")
  assert.equal(retryable.processing_state, "retryable_error")
  assert.equal(retryable.last_error, "Temporary issue")

  const nonRetryable = buildWebhookFailureUpdate(
    new NonRetryableWebhookError("Permanent metadata mismatch"),
    "2026-04-26T01:00:00.000Z",
  )
  assert.equal(nonRetryable.processing_state, "non_retryable_error")
  assert.equal(nonRetryable.last_error, "Permanent metadata mismatch")
})
