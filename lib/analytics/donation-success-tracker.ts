import type { StoredConsent } from "./consent"

type DonationTrackingGateInput = {
  paymentStatus: string | null
  sessionId: string
  storedConsent: StoredConsent | null
  alreadyTracked: boolean
}

export function isAnalyticsConsentGranted(storedConsent: StoredConsent | null): boolean {
  return Boolean(storedConsent?.analytics)
}

export function shouldTrackDonationSucceeded({
  paymentStatus,
  sessionId,
  storedConsent,
  alreadyTracked,
}: DonationTrackingGateInput): boolean {
  if (paymentStatus !== "paid") return false
  if (!sessionId) return false
  if (alreadyTracked) return false
  return isAnalyticsConsentGranted(storedConsent)
}
