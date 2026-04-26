import {
  DONATION_DEFAULT_CURRENCY,
  DONATION_MAX_AMOUNT_CENTS,
  DONATION_MIN_AMOUNT_CENTS,
  normalizeDonationAmountCents,
  normalizeOptionalText,
} from "./donation-workflow.mjs"

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function normalizeOptionalEmail(value) {
  const email = normalizeOptionalText(value, 320)
  if (!email) return null
  if (!EMAIL_RE.test(email)) return null
  return email.toLowerCase()
}

/**
 * Validate a POST body for /api/donations/create-session.
 * Returns { ok: true, value } or { ok: false, error, status }.
 */
export function validateDonationCheckoutInput(body) {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "invalid_body", status: 400 }
  }
  const amountCents = normalizeDonationAmountCents(body.amountCents)
  if (amountCents === null) {
    return {
      ok: false,
      error: "invalid_amount",
      status: 400,
      details: {
        min: DONATION_MIN_AMOUNT_CENTS,
        max: DONATION_MAX_AMOUNT_CENTS,
      },
    }
  }

  const donorName = normalizeOptionalText(body.donorName, 120)
  const donorEmail = normalizeOptionalEmail(body.donorEmail)
  const donorMessage = normalizeOptionalText(body.message, 2000)
  const successUrl = typeof body.successUrl === "string" ? body.successUrl : null
  const cancelUrl = typeof body.cancelUrl === "string" ? body.cancelUrl : null

  return {
    ok: true,
    value: {
      amountCents,
      currency: DONATION_DEFAULT_CURRENCY,
      donorName,
      donorEmail,
      donorMessage,
      successUrl,
      cancelUrl,
    },
  }
}

/**
 * Build a Stripe Checkout session for a one-time donation and persist a
 * donation_intent row for audit. Pure-ish helper so it can be exercised by
 * node:test with mocked deps.
 *
 * @param {{
 *   admin: import('@supabase/supabase-js').SupabaseClient,
 *   stripe: { checkout: { sessions: { create: Function } } },
 *   siteId: string,
 *   siteSlug: string,
 *   baseUrl: string,
 *   input: ReturnType<typeof validateDonationCheckoutInput>['value'],
 *   nowIso?: string,
 * }} deps
 */
export async function createDonationCheckoutSession(deps) {
  const { admin, stripe, siteId, siteSlug, baseUrl, input } = deps
  const nowIso = deps.nowIso ?? new Date().toISOString()

  const insertResult = await admin
    .from("donation_intents")
    .insert({
      site_id: siteId,
      amount_cents: input.amountCents,
      currency: input.currency,
      donor_name: input.donorName,
      donor_email: input.donorEmail,
      donor_message: input.donorMessage,
      status: "created",
      metadata: {
        site_slug: siteSlug,
        scope: "platform",
      },
    })
    .select("id")
    .single()

  if (insertResult.error || !insertResult.data) {
    throw insertResult.error ?? new Error("Failed to insert donation intent.")
  }

  const intentId = insertResult.data.id

  const successUrl =
    input.successUrl
    ?? `${baseUrl}/support/thanks?session_id={CHECKOUT_SESSION_ID}`
  const cancelUrl = input.cancelUrl ?? `${baseUrl}/support`

  let session
  try {
    session = await stripe.checkout.sessions.create({
      mode: "payment",
      success_url: successUrl,
      cancel_url: cancelUrl,
      customer_email: input.donorEmail ?? undefined,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: input.currency,
            unit_amount: input.amountCents,
            product_data: {
              name: "Donation to OurEchoes.org",
            },
          },
        },
      ],
      metadata: {
        donation_intent_id: intentId,
        site_id: siteId,
        site_slug: siteSlug,
        donor_name: input.donorName ?? "",
        donor_message: input.donorMessage ?? "",
        scope: "platform",
      },
      payment_intent_data: {
        metadata: {
          donation_intent_id: intentId,
          site_id: siteId,
          site_slug: siteSlug,
          scope: "platform",
        },
      },
    })
  } catch (error) {
    await admin
      .from("donation_intents")
      .update({
        status: "failed",
        failure_code: "checkout_session_create_failed",
        failure_message: error instanceof Error ? error.message.slice(0, 500) : "Unknown error",
        updated_at: new Date().toISOString(),
      })
      .eq("id", intentId)
    throw error
  }

  await admin
    .from("donation_intents")
    .update({
      stripe_checkout_session_id: session.id,
      stripe_payment_intent_id:
        typeof session.payment_intent === "string" ? session.payment_intent : null,
      status: "pending",
      updated_at: nowIso,
      metadata: {
        site_slug: siteSlug,
        scope: "platform",
        checkout_session_url_present: Boolean(session.url),
      },
    })
    .eq("id", intentId)

  return {
    donationIntentId: intentId,
    sessionId: session.id,
    url: session.url ?? null,
  }
}
