import posthog from "posthog-js"
import { detectBrowserSiteContext, initPostHog, isPostHogConfigured } from "./posthog-client"

type SiteContext = {
  site_id?: string | null
  site_slug?: string | null
  site_name?: string | null
  memorial_name?: string | null
}

let lastGroupedSlug: string | null = null

/** Reset the group memo so the next event re-emits `$groupidentify`. */
export function resetPostHogSiteGroupMemo(): void {
  lastGroupedSlug = null
}

/**
 * Associate subsequent events with a "site" group keyed by the memorial
 * subdomain slug. Idempotent per-slug to avoid spamming `$groupidentify`
 * events on every pageview within the same memorial.
 */
function applyPostHogSiteGroup(merged: EventProperties): void {
  const slug = typeof merged.site_slug === "string" ? merged.site_slug : null
  if (!slug) return
  const groupProps: Record<string, unknown> = { slug }
  if (typeof merged.site_name === "string") groupProps.name = merged.site_name
  if (typeof merged.memorial_name === "string")
    groupProps.memorial_name = merged.memorial_name
  try {
    if (lastGroupedSlug === slug) {
      // Already associated this session; PostHog will keep applying the group
      // to subsequent events automatically. No need to re-emit groupidentify.
      return
    }
    posthog.group("site", slug, groupProps)
    lastGroupedSlug = slug
  } catch {
    // ignore
  }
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
  if (siteContext?.site_name) {
    merged.site_name = siteContext.site_name
  }
  if (siteContext?.memorial_name) {
    merged.memorial_name = siteContext.memorial_name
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
  const merged = withSiteContext(properties, siteContext)
  applyPostHogSiteGroup(merged)
  posthog.capture(eventName, merged)
}

export function trackPostHogPageview(siteContext?: SiteContext): void {
  if (!isPostHogConfigured()) return
  if (typeof window === "undefined") return

  initPostHog()
  const merged = withSiteContext(
    {
      pathname: window.location.pathname,
      search: window.location.search,
      url: window.location.href,
    },
    siteContext,
  )
  applyPostHogSiteGroup(merged)
  posthog.capture("$pageview", merged)
}
