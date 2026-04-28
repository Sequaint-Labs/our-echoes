"use client"

import { useEffect } from "react"
import { trackCta } from "@/lib/analytics/cta-tracking"
import { CONSENT_COOKIE, readStoredConsent } from "@/lib/analytics/consent"
import { shouldTrackDonationSucceeded } from "@/lib/analytics/donation-success-tracker"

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
    if (!sessionId) return
    const dedupeKey = `oe.donation_succeeded.${sessionId}`
    let active = true
    let intervalId: number | null = null

    const stopWatching = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId)
        intervalId = null
      }
    }

    const hasAlreadyTracked = (): boolean => {
      try {
        return window.sessionStorage.getItem(dedupeKey) === "1"
      } catch {
        // sessionStorage may be unavailable (private mode); treat as not tracked.
        return false
      }
    }

    const markTracked = (): void => {
      try {
        window.sessionStorage.setItem(dedupeKey, "1")
      } catch {
        // ignore
      }
    }

    const ensureGtmConsentUpdated = (consent: { analytics: boolean; marketing: boolean }) => {
      if (typeof window === "undefined") return
      window.dataLayer = window.dataLayer || []
      if (!window.gtag) {
        window.gtag = function gtag(...args: unknown[]) {
          window.dataLayer!.push(args)
        }
      }
      window.gtag("consent", "update", {
        analytics_storage: consent.analytics ? "granted" : "denied",
        ad_storage: consent.marketing ? "granted" : "denied",
        ad_user_data: consent.marketing ? "granted" : "denied",
        ad_personalization: consent.marketing ? "granted" : "denied",
      })
    }

    const fireIfReady = () => {
      if (!active) return

      const alreadyTracked = hasAlreadyTracked()
      const storedConsent = readStoredConsent()

      if (
        !shouldTrackDonationSucceeded({
          paymentStatus,
          sessionId,
          storedConsent,
          alreadyTracked,
        })
      ) {
        if (alreadyTracked) {
          stopWatching()
        }
        return
      }

      // Push consent update to GTM before firing the event so GTM's
      // internal consent state reflects the stored choice. This prevents
      // the race where the ConsentProvider's effect hasn't run yet.
      ensureGtmConsentUpdated(storedConsent!)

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

      markTracked()
      stopWatching()
    }

    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== CONSENT_COOKIE) return
      fireIfReady()
    }

    fireIfReady()
    intervalId = window.setInterval(fireIfReady, 500)
    window.addEventListener("storage", onStorage)

    return () => {
      active = false
      stopWatching()
      window.removeEventListener("storage", onStorage)
    }
  }, [sessionId, amountCents, currency, paymentStatus])

  return null
}
