import { NextResponse } from "next/server"
import type Stripe from "stripe"
import {
  NonRetryableWebhookError,
  buildWebhookFailureUpdate,
  buildWebhookProcessingUpdate,
  buildWebhookSuccessUpdate,
  isNonRetryableWebhookError,
} from "@/lib/donations/donation-workflow.mjs"
import {
  getDonationIntentByCheckoutSessionId,
  getDonationIntentById,
  getWebhookEventByStripeId,
  updateDonationIntentById,
  updateWebhookEventById,
  upsertDonationReceipt,
  upsertWebhookEvent,
} from "@/lib/donations/store"
import { createAdminClient } from "@/lib/supabase/admin"
import { getStripeClient, getStripeWebhookSecret } from "@/lib/stripe/server"

export const runtime = "nodejs"

function asStringRecord(input: unknown): Record<string, string> {
  if (!input || typeof input !== "object") return {}
  return Object.entries(input as Record<string, unknown>).reduce<Record<string, string>>(
    (acc, [key, value]) => {
      if (typeof value === "string" && value.length) {
        acc[key] = value
      }
      return acc
    },
    {},
  )
}

function extractMetadata(event: Stripe.Event): Record<string, string> {
  if (event.type === "checkout.session.completed") {
    return asStringRecord((event.data.object as Stripe.Checkout.Session).metadata)
  }
  return {}
}

function getSiteIdFromEvent(event: Stripe.Event): string | null {
  const metadata = extractMetadata(event)
  return metadata.site_id ?? null
}

async function processCheckoutSessionCompleted(
  admin: ReturnType<typeof createAdminClient>,
  event: Stripe.Event,
): Promise<void> {
  const session = event.data.object as Stripe.Checkout.Session
  const metadata = extractMetadata(event)
  const donationIntentIdFromMetadata = metadata.donation_intent_id ?? null
  const intent = donationIntentIdFromMetadata
    ? await getDonationIntentById(admin, donationIntentIdFromMetadata)
    : await getDonationIntentByCheckoutSessionId(admin, session.id)

  if (!intent) {
    throw new NonRetryableWebhookError("Donation intent could not be found for checkout completion event.")
  }

  const nowIso = new Date().toISOString()
  const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : null

  await updateDonationIntentById(admin, intent.id, {
    status: "succeeded",
    stripe_product_id: metadata.stripe_product_id ?? intent.stripe_product_id,
    stripe_default_price_id: metadata.stripe_default_price_id ?? intent.stripe_default_price_id,
    stripe_checkout_session_id: session.id,
    stripe_payment_intent_id: paymentIntentId,
    completed_at: nowIso,
    failure_code: null,
    failure_message: null,
    updated_at: nowIso,
    metadata: {
      webhook_event_id: event.id,
      webhook_event_type: event.type,
      payment_status: session.payment_status ?? null,
    },
  })

  await upsertDonationReceipt(admin, {
    site_id: intent.site_id,
    donation_intent_id: intent.id,
    stripe_event_id: event.id,
    stripe_charge_id: null,
    stripe_payment_intent_id: paymentIntentId,
    amount_cents: session.amount_total ?? intent.amount_cents,
    currency: session.currency ?? intent.currency,
    donor_email: session.customer_details?.email ?? intent.donor_email,
    receipt_url: null,
    status: "ready",
    metadata: {
      stripe_product_id: metadata.stripe_product_id ?? intent.stripe_product_id,
      stripe_default_price_id: metadata.stripe_default_price_id ?? intent.stripe_default_price_id,
      stripe_checkout_session_id: session.id,
      payment_status: session.payment_status ?? null,
    },
    updated_at: nowIso,
  })
}

async function handleDonationWebhookEvent(
  admin: ReturnType<typeof createAdminClient>,
  event: Stripe.Event,
): Promise<void> {
  if (event.type === "checkout.session.completed") {
    await processCheckoutSessionCompleted(admin, event)
  }
}

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature")
  if (!signature) {
    return NextResponse.json({ ok: false, error: "missing_signature" }, { status: 400 })
  }

  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
  } catch {
    return NextResponse.json(
      { ok: false, error: "service_role_not_configured" },
      { status: 500 },
    )
  }

  let event: Stripe.Event
  try {
    const rawBody = await request.text()
    event = getStripeClient().webhooks.constructEvent(
      rawBody,
      signature,
      getStripeWebhookSecret(),
    )
  } catch (error) {
    console.error("[Stripe Webhook] Signature verification failed:", error)
    return NextResponse.json({ ok: false, error: "invalid_signature" }, { status: 400 })
  }

  const nowIso = new Date().toISOString()
  const existingWebhook = await getWebhookEventByStripeId(admin, event.id)
  if (existingWebhook?.processing_state === "processed") {
    return NextResponse.json({ ok: true, duplicate: true, eventId: event.id })
  }

  const processingPatch = buildWebhookProcessingUpdate(
    existingWebhook?.attempts ?? 0,
    nowIso,
  )

  const webhookRecord = await upsertWebhookEvent(admin, {
    site_id: getSiteIdFromEvent(event),
    stripe_event_id: event.id,
    stripe_event_type: event.type,
    payload: event as unknown as Record<string, unknown>,
    processing_state: processingPatch.processing_state,
    attempts: processingPatch.attempts,
    last_error: processingPatch.last_error,
    received_at: existingWebhook?.received_at ?? nowIso,
    last_processed_at: processingPatch.last_processed_at,
    updated_at: processingPatch.updated_at,
  })

  try {
    if (event.type === "checkout.session.completed") {
      await handleDonationWebhookEvent(admin, event)
    }
    const successPatch = buildWebhookSuccessUpdate(new Date().toISOString())
    await updateWebhookEventById(admin, webhookRecord.id, successPatch)
    return NextResponse.json({
      ok: true,
      processed: event.type === "checkout.session.completed",
      ignored: event.type !== "checkout.session.completed",
      eventId: event.id,
    })
  } catch (error) {
    const failurePatch = buildWebhookFailureUpdate(error, new Date().toISOString())
    await updateWebhookEventById(admin, webhookRecord.id, failurePatch)

    if (isNonRetryableWebhookError(error)) {
      console.error("[Stripe Webhook] Non-retryable processing error:", error)
      return NextResponse.json({
        ok: true,
        processed: false,
        nonRetryable: true,
        eventId: event.id,
      })
    }

    console.error("[Stripe Webhook] Retryable processing error:", error)
    return NextResponse.json(
      { ok: false, processed: false, eventId: event.id },
      { status: 500 },
    )
  }
}
