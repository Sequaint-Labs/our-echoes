import posthog from "posthog-js"

type SiteContext = {
  site_id?: string
  site_slug?: string
}

const POSTHOG_KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY
const POSTHOG_HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST

let isInitialized = false

export function isPostHogConfigured(): boolean {
  return Boolean(POSTHOG_KEY && POSTHOG_HOST)
}

export function initPostHog(): void {
  if (typeof window === "undefined") return
  if (isInitialized || !isPostHogConfigured()) return

  posthog.init(POSTHOG_KEY!, {
    api_host: POSTHOG_HOST,
    person_profiles: "identified_only",
    autocapture: false,
    capture_pageview: false,
    capture_pageleave: true,
  })

  isInitialized = true
}

function getSiteSlugFromHostname(hostname: string): string | null {
  const normalized = hostname.toLowerCase()
  if (!normalized.endsWith(".ourechoes.org")) return null
  const labels = normalized.split(".")
  if (labels.length !== 3) return null
  const slug = labels[0]
  if (!slug || slug === "www") return null
  return slug
}

export function detectBrowserSiteContext(): SiteContext {
  if (typeof window === "undefined") return {}

  const params = new URLSearchParams(window.location.search)
  const siteFromQuery = params.get("site")
  const siteFromHost = getSiteSlugFromHostname(window.location.hostname)
  const siteSlug = siteFromHost || siteFromQuery || undefined

  return siteSlug ? { site_slug: siteSlug } : {}
}
