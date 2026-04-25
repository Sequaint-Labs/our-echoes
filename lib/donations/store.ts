import type { SupabaseClient } from "@supabase/supabase-js"

type AdminClient = SupabaseClient<any, "public", any>

export type DonationIntentRecord = {
  id: string
  site_id: string
  stripe_product_id: string | null
  stripe_default_price_id: string | null
  stripe_checkout_session_id: string | null
  stripe_payment_intent_id: string | null
  amount_cents: number
  currency: string
  donor_email: string | null
  status: string
}

export type DonationWebhookEventRecord = {
  id: string
  stripe_event_id: string
  processing_state: string
  attempts: number
  received_at: string
}

type DonationIntentInsert = {
  site_id: string
  amount_cents: number
  currency: string
  donor_name: string | null
  donor_email: string | null
  donor_message: string | null
  metadata: Record<string, unknown>
  status: "created" | "pending" | "succeeded" | "failed" | "canceled"
}

type DonationIntentUpdate = {
  stripe_product_id?: string | null
  stripe_default_price_id?: string | null
  stripe_checkout_session_id?: string | null
  stripe_payment_intent_id?: string | null
  status?: "created" | "pending" | "succeeded" | "failed" | "canceled"
  failure_code?: string | null
  failure_message?: string | null
  completed_at?: string | null
  metadata?: Record<string, unknown>
  updated_at?: string
}

type DonationWebhookEventUpsert = {
  site_id: string | null
  stripe_event_id: string
  stripe_event_type: string
  payload: Record<string, unknown>
  processing_state: string
  attempts: number
  last_error: string | null
  received_at: string
  last_processed_at: string | null
  updated_at: string
}

export async function insertDonationIntent(
  admin: AdminClient,
  payload: DonationIntentInsert,
): Promise<DonationIntentRecord> {
  const { data, error } = await admin
    .from("donation_intents")
    .insert(payload)
    .select("id, site_id, stripe_product_id, stripe_default_price_id, stripe_checkout_session_id, stripe_payment_intent_id, amount_cents, currency, donor_email, status")
    .single()

  if (error) throw error
  return data
}

export async function updateDonationIntentById(
  admin: AdminClient,
  donationIntentId: string,
  patch: DonationIntentUpdate,
): Promise<void> {
  const { error } = await admin
    .from("donation_intents")
    .update(patch)
    .eq("id", donationIntentId)

  if (error) throw error
}

export async function updateDonationIntentByStripePaymentIntent(
  admin: AdminClient,
  paymentIntentId: string,
  patch: DonationIntentUpdate,
): Promise<void> {
  const { error } = await admin
    .from("donation_intents")
    .update(patch)
    .eq("stripe_payment_intent_id", paymentIntentId)

  if (error) throw error
}

export async function getDonationIntentById(
  admin: AdminClient,
  donationIntentId: string,
): Promise<DonationIntentRecord | null> {
  const { data, error } = await admin
    .from("donation_intents")
    .select("id, site_id, stripe_product_id, stripe_default_price_id, stripe_checkout_session_id, stripe_payment_intent_id, amount_cents, currency, donor_email, status")
    .eq("id", donationIntentId)
    .maybeSingle()

  if (error) throw error
  return data
}

export async function getDonationIntentByCheckoutSessionId(
  admin: AdminClient,
  checkoutSessionId: string,
): Promise<DonationIntentRecord | null> {
  const { data, error } = await admin
    .from("donation_intents")
    .select("id, site_id, stripe_product_id, stripe_default_price_id, stripe_checkout_session_id, stripe_payment_intent_id, amount_cents, currency, donor_email, status")
    .eq("stripe_checkout_session_id", checkoutSessionId)
    .maybeSingle()

  if (error) throw error
  return data
}

export async function getWebhookEventByStripeId(
  admin: AdminClient,
  stripeEventId: string,
): Promise<DonationWebhookEventRecord | null> {
  const { data, error } = await admin
    .from("donation_webhook_events")
    .select("id, stripe_event_id, processing_state, attempts, received_at")
    .eq("stripe_event_id", stripeEventId)
    .maybeSingle()

  if (error) throw error
  return data
}

export async function upsertWebhookEvent(
  admin: AdminClient,
  payload: DonationWebhookEventUpsert,
): Promise<DonationWebhookEventRecord> {
  const { data, error } = await admin
    .from("donation_webhook_events")
    .upsert(payload, { onConflict: "stripe_event_id" })
    .select("id, stripe_event_id, processing_state, attempts, received_at")
    .single()

  if (error) throw error
  return data
}

export async function updateWebhookEventById(
  admin: AdminClient,
  id: string,
  patch: {
    processing_state: string
    last_error?: string | null
    last_processed_at?: string | null
    updated_at?: string
  },
): Promise<void> {
  const { error } = await admin
    .from("donation_webhook_events")
    .update(patch)
    .eq("id", id)

  if (error) throw error
}

export async function upsertDonationReceipt(
  admin: AdminClient,
  payload: {
    site_id: string
    donation_intent_id: string
    stripe_event_id: string | null
    stripe_charge_id: string | null
    stripe_payment_intent_id: string | null
    amount_cents: number
    currency: string
    donor_email: string | null
    receipt_url: string | null
    status: "ready" | "sent" | "failed"
    metadata: Record<string, unknown>
    updated_at: string
  },
): Promise<void> {
  const { error } = await admin
    .from("donation_receipts")
    .upsert(payload, { onConflict: "donation_intent_id" })

  if (error) throw error
}
