import { NonRetryableWebhookError } from "./donation-workflow.mjs"

const SUCCESS_EVENTS = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
])
const FAILURE_EVENTS = new Set(["payment_intent.payment_failed"])

export const SUPPORTED_DONATION_WEBHOOK_EVENTS = new Set([
  ...SUCCESS_EVENTS,
  ...FAILURE_EVENTS,
])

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
  return { processed: false, ignored: true }
}
