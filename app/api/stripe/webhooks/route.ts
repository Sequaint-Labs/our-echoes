import { NextResponse } from "next/server"
import type Stripe from "stripe"
import {
  buildWebhookFailureUpdate,
  buildWebhookProcessingUpdate,
  buildWebhookSuccessUpdate,
  isNonRetryableWebhookError,
} from "@/lib/donations/donation-workflow.mjs"
import {
  SUPPORTED_DONATION_WEBHOOK_EVENTS,
  processStripeDonationEvent,
} from "@/lib/donations/webhook-processing.mjs"
import {
  getWebhookEventByStripeId,
  updateWebhookEventById,
  upsertWebhookEvent,
} from "@/lib/donations/store"
import { createAdminClient } from "@/lib/supabase/admin"
import { getStripeClient, getStripeWebhookSecret } from "@/lib/stripe/server"
import { logActivity } from "@/lib/activity-log"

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

function getSiteIdFromEvent(event: Stripe.Event): string | null {
  const obj = event.data.object as { metadata?: Record<string, unknown> } | null
  const metadata = asStringRecord(obj?.metadata ?? {})
  return metadata.site_id ?? null
}

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature")
  if (!signature) {
    return NextResponse.json({ ok: false, error: "missing_signature" }, { status: 400 })
  }

  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) {
    console.error("[Stripe Webhook] Stripe env vars are not configured.")
    return NextResponse.json(
      { ok: false, error: "stripe_not_configured" },
      { status: 503 },
    )
  }

  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
  } catch {
    return NextResponse.json(
      { ok: false, error: "service_role_not_configured" },
      { status: 503 },
    )
  }

  // App Router requires reading the raw body for signature verification.
  const rawBody = await request.text()

  let event: Stripe.Event
  try {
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
    let processed = false
    let ignored = true
    if (SUPPORTED_DONATION_WEBHOOK_EVENTS.has(event.type)) {
      const result = await processStripeDonationEvent(
        { admin, logActivity },
        event as unknown as { id: string; type: string; data: { object: unknown } },
      )
      processed = result.processed
      ignored = result.ignored
    }
    const successPatch = buildWebhookSuccessUpdate(new Date().toISOString())
    await updateWebhookEventById(admin, webhookRecord.id, successPatch)
    return NextResponse.json({ ok: true, processed, ignored, eventId: event.id })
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
