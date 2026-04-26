import { NonRetryableWebhookError } from "./donation-workflow.mjs"

const SUCCESS_EVENTS = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
])
const FAILURE_EVENTS = new Set(["payment_intent.payment_failed"])
const REFUND_EVENTS = new Set(["charge.refunded", "refund.updated"])

export const SUPPORTED_DONATION_WEBHOOK_EVENTS = new Set([
  ...SUCCESS_EVENTS,
  ...FAILURE_EVENTS,
  ...REFUND_EVENTS,
])

/**
 * Pure helper. Given the original charge amount and total refunded, return
 * the persisted refund status: null when nothing was refunded, "partial" when
 * 0 < refunded < amount, "full" when refunded >= amount.
 *
 * Treats negative / non-numeric inputs as zero.
 *
 * @param {number} amountCents
 * @param {number} refundedCents
 * @returns {null | "partial" | "full"}
 */
export function decideRefundStatus(amountCents, refundedCents) {
  const amount = Number.isFinite(amountCents) && amountCents > 0 ? amountCents : 0
  const refunded = Number.isFinite(refundedCents) && refundedCents > 0 ? refundedCents : 0
  if (refunded <= 0) return null
  if (amount > 0 && refunded >= amount) return "full"
  return "partial"
}

function asStringRecord(input) {
  if (!input || typeof input !== "object") return {}
  const out = {}
  for (const [k, v] of Object.entries(input)) {
    if (typeof v === "string" && v.length > 0) out[k] = v
  }
  return out
}

function eventMetadata(event) {
  const obj = event?.data?.object
  if (!obj) return {}
  return asStringRecord(obj.metadata)
}

async function findIntent(admin, { intentId, sessionId, paymentIntentId }) {
  const select =
    "id, site_id, amount_cents, currency, donor_email, status, stripe_checkout_session_id, stripe_payment_intent_id"
  if (intentId) {
    const { data, error } = await admin
      .from("donation_intents")
      .select(select)
      .eq("id", intentId)
      .maybeSingle()
    if (error) throw error
    if (data) return data
  }
  if (sessionId) {
    const { data, error } = await admin
      .from("donation_intents")
      .select(select)
      .eq("stripe_checkout_session_id", sessionId)
      .maybeSingle()
    if (error) throw error
    if (data) return data
  }
  if (paymentIntentId) {
    const { data, error } = await admin
      .from("donation_intents")
      .select(select)
      .eq("stripe_payment_intent_id", paymentIntentId)
      .maybeSingle()
    if (error) throw error
    if (data) return data
  }
  return null
}

async function handleSuccessEvent(deps, event) {
  const { admin, logActivity } = deps
  const session = event.data.object
  const metadata = eventMetadata(event)
  const intent = await findIntent(admin, {
    intentId: metadata.donation_intent_id ?? null,
    sessionId: session.id ?? null,
    paymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : null,
  })
  if (!intent) {
    throw new NonRetryableWebhookError(
      "Donation intent could not be found for checkout completion event.",
    )
  }

  const nowIso = new Date().toISOString()
  const paymentIntentId =
    typeof session.payment_intent === "string" ? session.payment_intent : null
  const amountCents = session.amount_total ?? intent.amount_cents
  const currency = (session.currency ?? intent.currency ?? "eur").toLowerCase()

  const intentUpdate = await admin
    .from("donation_intents")
    .update({
      status: "succeeded",
      stripe_checkout_session_id: session.id,
      stripe_payment_intent_id: paymentIntentId,
      completed_at: nowIso,
      failure_code: null,
      failure_message: null,
      updated_at: nowIso,
    })
    .eq("id", intent.id)
  if (intentUpdate.error) throw intentUpdate.error

  const receiptUpsert = await admin
    .from("donation_receipts")
    .upsert(
      {
        site_id: intent.site_id,
        donation_intent_id: intent.id,
        stripe_event_id: event.id,
        stripe_charge_id: null,
        stripe_payment_intent_id: paymentIntentId,
        amount_cents: amountCents,
        currency,
        donor_email: session.customer_details?.email ?? intent.donor_email ?? null,
        receipt_url: null,
        status: "ready",
        metadata: {
          stripe_checkout_session_id: session.id,
          payment_status: session.payment_status ?? null,
          source_event_type: event.type,
        },
        updated_at: nowIso,
      },
      { onConflict: "donation_intent_id" },
    )
  if (receiptUpsert.error) throw receiptUpsert.error

  if (typeof logActivity === "function") {
    try {
      await logActivity({
        action: "donation_succeeded",
        targetType: "system",
        targetId: intent.id,
        siteId: intent.site_id,
        details: {
          amount_cents: amountCents,
          currency,
          donation_intent_id: intent.id,
          stripe_event_type: event.type,
        },
      })
    } catch (error) {
      console.error("[Donations] activity log failed:", error)
    }
  }
}

async function handleFailureEvent(deps, event) {
  const { admin } = deps
  const paymentIntent = event.data.object
  const metadata = asStringRecord(paymentIntent.metadata)
  const intent = await findIntent(admin, {
    intentId: metadata.donation_intent_id ?? null,
    sessionId: null,
    paymentIntentId: typeof paymentIntent.id === "string" ? paymentIntent.id : null,
  })
  if (!intent) return

  const nowIso = new Date().toISOString()
  const lastError = paymentIntent.last_payment_error ?? null
  const update = await admin
    .from("donation_intents")
    .update({
      status: "failed",
      failure_code: lastError?.code ?? "payment_failed",
      failure_message: lastError?.message ? String(lastError.message).slice(0, 500) : null,
      stripe_payment_intent_id: paymentIntent.id ?? intent.stripe_payment_intent_id,
      updated_at: nowIso,
    })
    .eq("id", intent.id)
  if (update.error) throw update.error
}

async function findReceiptForRefund(admin, { paymentIntentId, chargeId }) {
  const select =
    "id, site_id, donation_intent_id, amount_cents, currency, refunded_amount, refunded_at, refund_status, stripe_payment_intent_id, stripe_charge_id"
  if (paymentIntentId) {
    const { data, error } = await admin
      .from("donation_receipts")
      .select(select)
      .eq("stripe_payment_intent_id", paymentIntentId)
      .maybeSingle()
    if (error) throw error
    if (data) return data
  }
  if (chargeId) {
    const { data, error } = await admin
      .from("donation_receipts")
      .select(select)
      .eq("stripe_charge_id", chargeId)
      .maybeSingle()
    if (error) throw error
    if (data) return data
  }
  return null
}

function pickRefundReason(charge) {
  // Prefer the most recent refund object's reason when available; fall back to
  // any refund.reason found on the charge.refunds.data list. Keep free text
  // short to fit the activity log + DB column.
  const list = Array.isArray(charge?.refunds?.data) ? charge.refunds.data : []
  const newest = list.length > 0 ? list[list.length - 1] : null
  const reason =
    newest?.reason ?? newest?.failure_reason ?? null
  return typeof reason === "string" && reason.length > 0
    ? reason.slice(0, 200)
    : null
}

async function handleChargeRefundedEvent(deps, event) {
  const { admin, logActivity } = deps
  const charge = event.data.object ?? {}
  const paymentIntentId =
    typeof charge.payment_intent === "string" ? charge.payment_intent : null
  const chargeId = typeof charge.id === "string" ? charge.id : null

  const receipt = await findReceiptForRefund(admin, { paymentIntentId, chargeId })
  if (!receipt) {
    // Race with checkout.session.completed: the receipt row may not exist yet.
    // Returning a non-error treats this as a no-op so Stripe can retry the
    // event after the receipt is in place. (Webhook idempotency is handled by
    // donation_webhook_events upstream.)
    return
  }

  const amountCents = Number(receipt.amount_cents) || 0
  const refundedCents =
    Number.isFinite(charge.amount_refunded) && charge.amount_refunded > 0
      ? Number(charge.amount_refunded)
      : 0
  const status = decideRefundStatus(amountCents, refundedCents)
  const nowIso = new Date().toISOString()
  const reason = pickRefundReason(charge)

  const patch = {
    stripe_charge_id: chargeId ?? receipt.stripe_charge_id ?? null,
    refunded_amount: refundedCents > 0 ? refundedCents : null,
    refunded_at: status ? nowIso : null,
    refund_reason: status ? reason : null,
    refund_status: status,
    updated_at: nowIso,
  }

  const update = await admin
    .from("donation_receipts")
    .update(patch)
    .eq("id", receipt.id)
  if (update.error) throw update.error

  if (status && typeof logActivity === "function") {
    try {
      await logActivity({
        action: "donation_refunded",
        targetType: "system",
        targetId: receipt.donation_intent_id,
        siteId: receipt.site_id,
        details: {
          amount_cents: amountCents,
          refunded_amount_cents: refundedCents,
          currency: receipt.currency,
          refund_status: status,
          reason: reason ?? null,
          donation_intent_id: receipt.donation_intent_id,
          stripe_event_type: event.type,
        },
      })
    } catch (error) {
      console.error("[Donations] refund activity log failed:", error)
    }
  }
}

async function handleRefundUpdatedEvent(deps, event) {
  const { admin } = deps
  const refund = event.data.object ?? {}
  const paymentIntentId =
    typeof refund.payment_intent === "string" ? refund.payment_intent : null
  const chargeId = typeof refund.charge === "string" ? refund.charge : null

  const receipt = await findReceiptForRefund(admin, { paymentIntentId, chargeId })
  if (!receipt) return

  const refundStatus = typeof refund.status === "string" ? refund.status : null
  // Only `succeeded` materially affects persisted refund state. `pending` we
  // ignore (charge.refunded fires when the refund completes); `failed` and
  // `canceled` mean we should clear refund state if no other refund applies.
  if (refundStatus !== "failed" && refundStatus !== "canceled") return

  // If a refund failed/canceled and the receipt currently records exactly
  // this refund's amount, roll the columns back to NULL. Otherwise leave the
  // state untouched (other refunds may exist on this charge).
  const refundAmount =
    Number.isFinite(refund.amount) && refund.amount > 0 ? Number(refund.amount) : 0
  const recorded = Number(receipt.refunded_amount) || 0
  if (recorded === 0 || recorded !== refundAmount) return

  const update = await admin
    .from("donation_receipts")
    .update({
      refunded_amount: null,
      refunded_at: null,
      refund_reason: null,
      refund_status: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", receipt.id)
  if (update.error) throw update.error
}

/**
 * Handle a Stripe webhook event for donations. Idempotency must be enforced
 * by the caller via donation_webhook_events.
 *
 * @param {{
 *   admin: import('@supabase/supabase-js').SupabaseClient,
 *   logActivity?: Function,
 * }} deps
 * @param {{ id: string, type: string, data: { object: any } }} event
 * @returns {Promise<{ processed: boolean, ignored: boolean }>}
 */
export async function processStripeDonationEvent(deps, event) {
  if (SUCCESS_EVENTS.has(event.type)) {
    await handleSuccessEvent(deps, event)
    return { processed: true, ignored: false }
  }
  if (FAILURE_EVENTS.has(event.type)) {
    await handleFailureEvent(deps, event)
    return { processed: true, ignored: false }
  }
  if (event.type === "charge.refunded") {
    await handleChargeRefundedEvent(deps, event)
    return { processed: true, ignored: false }
  }
  if (event.type === "refund.updated") {
    await handleRefundUpdatedEvent(deps, event)
    return { processed: true, ignored: false }
  }
  return { processed: false, ignored: true }
}
