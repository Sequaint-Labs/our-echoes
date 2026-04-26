import { NextResponse } from "next/server"
import {
  createDonationCheckoutSession,
  validateDonationCheckoutInput,
} from "@/lib/donations/checkout.mjs"
import { createAdminClient } from "@/lib/supabase/admin"
import { getStripeClient } from "@/lib/stripe/server"
import { FALLBACK_SITE_SLUG, getSiteBySlug } from "@/lib/tenancy/site-resolver"

export const runtime = "nodejs"

function normalizeAbsoluteHttpUrl(value: string | null): string | null {
  if (!value) return null
  try {
    const parsed = new URL(value)
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null
    return parsed.toString().replace(/\/$/, "")
  } catch {
    return null
  }
}

function inferRequestBaseUrl(request: Request): string {
  const explicitOrigin = normalizeAbsoluteHttpUrl(request.headers.get("origin"))
  if (explicitOrigin) return explicitOrigin

  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host")
  const protocol = request.headers.get("x-forwarded-proto") ?? "https"
  if (host) return `${protocol}://${host}`

  const fallback = normalizeAbsoluteHttpUrl(process.env.NEXT_PUBLIC_SITE_URL ?? null)
  return fallback ?? "http://localhost:3000"
}

export async function POST(request: Request) {
  if (!process.env.STRIPE_SECRET_KEY) {
    console.error("[Donations] STRIPE_SECRET_KEY is not configured.")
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

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 })
  }

  const validation = validateDonationCheckoutInput(body)
  if (!validation.ok) {
    return NextResponse.json(
      { ok: false, error: validation.error, details: validation.details ?? null },
      { status: validation.status ?? 400 },
    )
  }

  // Platform-only scope: every donation supports OurEchoes.org. We pin to the
  // platform fallback site for audit/reporting; per-memorial routing is a
  // future iteration (see ADR-0020).
  const site = await getSiteBySlug(FALLBACK_SITE_SLUG)
  if (!site) {
    console.error("[Donations] Platform fallback site not found.")
    return NextResponse.json(
      { ok: false, error: "platform_site_unavailable" },
      { status: 503 },
    )
  }

  const baseUrl = inferRequestBaseUrl(request)

  try {
    const stripe = getStripeClient()
    const result = await createDonationCheckoutSession({
      admin: admin as unknown as Parameters<typeof createDonationCheckoutSession>[0]["admin"],
      stripe: stripe as unknown as Parameters<typeof createDonationCheckoutSession>[0]["stripe"],
      siteId: site.id,
      siteSlug: site.slug,
      baseUrl,
      input: validation.value,
    })

    return NextResponse.json({
      ok: true,
      url: result.url,
      sessionId: result.sessionId,
      donationIntentId: result.donationIntentId,
    })
  } catch (error) {
    console.error("[Donations] Failed to create checkout session:", error)
    return NextResponse.json(
      { ok: false, error: "failed_to_create_checkout_session" },
      { status: 500 },
    )
  }
}
