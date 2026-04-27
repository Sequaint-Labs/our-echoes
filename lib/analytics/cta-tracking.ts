import { trackPostHogEvent } from "./posthog-events"

declare global {
  interface Window {
    dataLayer?: Array<Record<string, unknown>>
  }
}

/**
 * Fire a CTA / conversion-eligible event into both GTM (so Google Tag Manager
 * can configure GA4 + Google Ads conversion tags off `event` triggers) and
 * PostHog (so the same funnel is queryable inside the product).
 *
 * Name conventions:
 * - `start_create_memorial`     - homepage CTA click (top-of-funnel intent)
 * - `submit_create_memorial`    - /create form submitted (mid-funnel intent)
 * - `create_memorial`           - server action succeeded (strongest signal)
 *
 * Consent: GTM is loaded with Consent Mode v2 default-denied. Until the
 * visitor accepts analytics cookies, GA4 / Ads conversion tags fire in
 * cookieless mode. The dataLayer push itself is unconditional - that's the
 * intended behavior; downstream consent gating is handled by the tags.
 */
export function trackCta(
  eventName: string,
  properties: Record<string, unknown> = {},
): void {
  if (typeof window === "undefined") return

  try {
    window.dataLayer = window.dataLayer || []
    window.dataLayer.push({ event: eventName, ...properties })
  } catch {
    // ignore
  }

  try {
    trackPostHogEvent(eventName, properties)
  } catch {
    // ignore
  }
}
