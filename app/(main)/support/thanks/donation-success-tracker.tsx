"use client"

import { useEffect } from "react"
import { trackCta } from "@/lib/analytics/cta-tracking"

type DonationSuccessTrackerProps = {
  sessionId: string
  amountCents: number | null
  currency: string | null
  paymentStatus: string | null
}

/**
 * Fires `donation_succeeded` into the dataLayer + PostHog exactly once per
 * Stripe checkout session_id. The event carries `transaction_id` (the Stripe
 * session id) and `value` / `currency`, which is what Google Ads needs for
 * conversion dedup and revenue tracking.
 *
 * Only fires when Stripe reports the session as paid. Pending / failed
 * sessions never count as a conversion.
 */
export function DonationSuccessTracker({
  sessionId,
  amountCents,
  currency,
  paymentStatus,
}: DonationSuccessTrackerProps) {
  useEffect(() => {
    if (paymentStatus !== "paid") return
    if (!sessionId) return

    const dedupeKey = `oe.donation_succeeded.${sessionId}`
    try {
      if (typeof window !== "undefined" && window.sessionStorage.getItem(dedupeKey)) {
        return
      }
    } catch {
      // sessionStorage may be unavailable (private mode); fall through to fire.
    }

    const value =
      typeof amountCents === "number" && Number.isFinite(amountCents)
        ? Math.round(amountCents) / 100
        : undefined

    trackCta("donation_succeeded", {
      transaction_id: sessionId,
      value,
      currency: currency ? currency.toUpperCase() : undefined,
      payment_status: paymentStatus,
    })

    try {
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(dedupeKey, "1")
      }
    } catch {
      // ignore
    }
  }, [sessionId, amountCents, currency, paymentStatus])

  return null
}
