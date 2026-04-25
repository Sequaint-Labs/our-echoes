import posthog from "posthog-js"
import { detectBrowserSiteContext, initPostHog, isPostHogConfigured } from "./posthog-client"

type SiteContext = {
  site_id?: string | null
  site_slug?: string | null
}

type EventProperties = Record<string, unknown>

function withSiteContext(
  properties: EventProperties = {},
  siteContext?: SiteContext,
): EventProperties {
  const browserContext = detectBrowserSiteContext()

  const merged: EventProperties = {
    ...properties,
    ...browserContext,
  }

  if (siteContext?.site_id) {
    merged.site_id = siteContext.site_id
  }
  if (siteContext?.site_slug) {
    merged.site_slug = siteContext.site_slug
  }

  return merged
}

export function trackPostHogEvent(
  eventName: string,
  properties: EventProperties = {},
  siteContext?: SiteContext,
): void {
  if (!isPostHogConfigured()) return
  if (typeof window === "undefined") return

  initPostHog()
  posthog.capture(eventName, withSiteContext(properties, siteContext))
}

export function trackPostHogPageview(siteContext?: SiteContext): void {
  if (!isPostHogConfigured()) return
  if (typeof window === "undefined") return

  initPostHog()
  posthog.capture("$pageview", withSiteContext({
    pathname: window.location.pathname,
    search: window.location.search,
    url: window.location.href,
  }, siteContext))
}
