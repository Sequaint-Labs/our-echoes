export const WEBHOOK_PROCESSING_STATES = {
  received: "received",
  processing: "processing",
  processed: "processed",
  retryable_error: "retryable_error",
  non_retryable_error: "non_retryable_error",
}

export class NonRetryableWebhookError extends Error {
  constructor(message) {
    super(message)
    this.name = "NonRetryableWebhookError"
  }
}

export function isNonRetryableWebhookError(error) {
  return error instanceof NonRetryableWebhookError
}

export function normalizeDonationAmountCents(input, minimumCents = 100, maximumCents = 10_000_000) {
  const numeric = Number(input)
  if (!Number.isInteger(numeric)) return null
  if (numeric < minimumCents || numeric > maximumCents) return null
  return numeric
}

export function normalizeCurrency(input) {
  const raw = String(input ?? "usd").trim().toLowerCase()
  if (!/^[a-z]{3}$/.test(raw)) return "usd"
  return raw
}

export function normalizeOptionalText(input, maxLength = 300) {
  const value = String(input ?? "").trim()
  if (!value) return null
  return value.slice(0, maxLength)
}

export function buildWebhookProcessingUpdate(existingAttempts, nowIso) {
  const attempts = Math.max(0, Number(existingAttempts) || 0) + 1
  return {
    processing_state: WEBHOOK_PROCESSING_STATES.processing,
    attempts,
    last_error: null,
    last_processed_at: null,
    updated_at: nowIso,
  }
}

export function buildWebhookSuccessUpdate(nowIso) {
  return {
    processing_state: WEBHOOK_PROCESSING_STATES.processed,
    last_error: null,
    last_processed_at: nowIso,
    updated_at: nowIso,
  }
}

export function buildWebhookFailureUpdate(error, nowIso) {
  const message = error instanceof Error ? error.message : "Unknown webhook failure"
  return {
    processing_state: isNonRetryableWebhookError(error)
      ? WEBHOOK_PROCESSING_STATES.non_retryable_error
      : WEBHOOK_PROCESSING_STATES.retryable_error,
    last_error: message.slice(0, 1000),
    updated_at: nowIso,
  }
}
