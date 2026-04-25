import { NextResponse } from "next/server"
import { resolveDonationSiteFromHeaders } from "@/lib/donations/site-context"
import { insertDonationIntent, updateDonationIntentById } from "@/lib/donations/store"
import { normalizeOptionalText } from "@/lib/donations/donation-workflow.mjs"
import { createAdminClient } from "@/lib/supabase/admin"
import { getStripeClient } from "@/lib/stripe/server"

type CreateDonationSessionBody = {
  siteSlug?: unknown
  donorName?: unknown
  donorEmail?: unknown
  message?: unknown
  successUrl?: unknown
  cancelUrl?: unknown
}

const BLUEPRINT_PRODUCT_NAME = "Example Product"
const BLUEPRINT_CURRENCY = "usd"
const BLUEPRINT_UNIT_AMOUNT = 2000

function normalizeAbsoluteHttpUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null
  try {
    const parsed = new URL(value)
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null
    return parsed.toString()
  } catch {
    return null
  }
}

function inferRequestBaseUrl(request: Request): string {
  const explicitOrigin = normalizeAbsoluteHttpUrl(request.headers.get("origin"))
  if (explicitOrigin) return explicitOrigin.replace(/\/$/, "")

  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host")
  const protocol = request.headers.get("x-forwarded-proto") ?? "https"
  if (host) return `${protocol}://${host}`

  const fallback = normalizeAbsoluteHttpUrl(process.env.NEXT_PUBLIC_SITE_URL)
  return fallback?.replace(/\/$/, "") ?? "http://localhost:3000"
}

function toOptionalEmail(value: unknown): string | null {
  const email = normalizeOptionalText(value, 320)
  if (!email) return null
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null
  return email.toLowerCase()
}

export async function POST(request: Request) {
  let donationIntentId: string | null = null
  let admin: ReturnType<typeof createAdminClient>

  try {
    admin = createAdminClient()
  } catch {
    return NextResponse.json(
      { ok: false, error: "service_role_not_configured" },
      { status: 500 },
    )
  }

  try {
    const body = (await request.json()) as CreateDonationSessionBody
    const donorName = normalizeOptionalText(body.donorName, 120)
    const donorEmail = toOptionalEmail(body.donorEmail)
    const donorMessage = normalizeOptionalText(body.message, 2000)

    const siteResolution = await resolveDonationSiteFromHeaders(
      request.headers,
      typeof body.siteSlug === "string" ? body.siteSlug : null,
    )

    const nowIso = new Date().toISOString()
    const intent = await insertDonationIntent(admin, {
      site_id: siteResolution.site.id,
      amount_cents: BLUEPRINT_UNIT_AMOUNT,
      currency: BLUEPRINT_CURRENCY,
      donor_name: donorName,
      donor_email: donorEmail,
      donor_message: donorMessage,
      status: "created",
      metadata: {
        site_slug: siteResolution.site.slug,
        site_resolution_source: siteResolution.source,
      },
    })

    donationIntentId = intent.id

    const baseUrl = inferRequestBaseUrl(request)
    const successUrl =
      normalizeAbsoluteHttpUrl(body.successUrl)
      ?? `${baseUrl}/support?donation=success&session_id={CHECKOUT_SESSION_ID}`
    const cancelUrl =
      normalizeAbsoluteHttpUrl(body.cancelUrl)
      ?? `${baseUrl}/support?donation=cancelled`

    const stripe = getStripeClient()
    const product = await stripe.products.create({
      name: BLUEPRINT_PRODUCT_NAME,
      default_price_data: {
        currency: BLUEPRINT_CURRENCY,
        unit_amount: BLUEPRINT_UNIT_AMOUNT,
      },
      metadata: {
        donation_intent_id: intent.id,
        site_id: siteResolution.site.id,
        site_slug: siteResolution.site.slug,
      },
    })

    const defaultPriceId =
      typeof product.default_price === "string"
        ? product.default_price
        : product.default_price?.id ?? null

    if (!defaultPriceId) {
      throw new Error("Stripe product was created without a default price.")
    }

    const checkoutSession = await stripe.checkout.sessions.create({
      mode: "payment",
      success_url: successUrl,
      cancel_url: cancelUrl,
      line_items: [
        {
          quantity: 1,
          price: defaultPriceId,
        },
      ],
      customer_email: donorEmail ?? undefined,
      metadata: {
        donation_intent_id: intent.id,
        site_id: siteResolution.site.id,
        site_slug: siteResolution.site.slug,
        donor_name: donorName ?? "",
        stripe_product_id: product.id,
        stripe_default_price_id: defaultPriceId,
      },
      payment_intent_data: {
        metadata: {
          donation_intent_id: intent.id,
          site_id: siteResolution.site.id,
          site_slug: siteResolution.site.slug,
          stripe_product_id: product.id,
          stripe_default_price_id: defaultPriceId,
        },
      },
    })

    await updateDonationIntentById(admin, intent.id, {
      stripe_product_id: product.id,
      stripe_default_price_id: defaultPriceId,
      stripe_checkout_session_id: checkoutSession.id,
      stripe_payment_intent_id:
        typeof checkoutSession.payment_intent === "string"
          ? checkoutSession.payment_intent
          : null,
      status: "pending",
      failure_code: null,
      failure_message: null,
      updated_at: nowIso,
      metadata: {
        site_slug: siteResolution.site.slug,
        stripe_product_id: product.id,
        stripe_default_price_id: defaultPriceId,
        checkout_session_url_present: Boolean(checkoutSession.url),
      },
    })

    return NextResponse.json({
      ok: true,
      donationIntentId: intent.id,
      checkoutSessionId: checkoutSession.id,
      checkoutUrl: checkoutSession.url,
      stripeProductId: product.id,
      stripeDefaultPriceId: defaultPriceId,
      site: {
        id: siteResolution.site.id,
        slug: siteResolution.site.slug,
        source: siteResolution.source,
      },
    })
  } catch (error) {
    if (donationIntentId) {
      try {
        await updateDonationIntentById(admin, donationIntentId, {
          status: "failed",
          failure_code: "checkout_session_create_failed",
          failure_message: error instanceof Error ? error.message.slice(0, 500) : "Unknown error",
          updated_at: new Date().toISOString(),
        })
      } catch (updateError) {
        console.error("[Donations] Failed to mark donation intent as failed:", updateError)
      }
    }

    console.error("[Donations] Failed to create checkout session:", error)
    return NextResponse.json(
      { ok: false, error: "failed_to_create_checkout_session" },
      { status: 500 },
    )
  }
}
