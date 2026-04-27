import posthog from "posthog-js"

type SiteContext = {
  site_id?: string
  site_slug?: string
  site_name?: string
  memorial_name?: string
}

const POSTHOG_KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY
const POSTHOG_HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST

let isInitialized = false

export function isPostHogConfigured(): boolean {
  return Boolean(POSTHOG_KEY && POSTHOG_HOST)
}

type InitOptions = {
  analyticsConsent?: boolean
}

/**
 * Initialize PostHog. When analytics consent has not been granted we run in
 * fully anonymous mode: memory-only persistence, no session recording, no
 * surveys, and no identified profile. The SDK is safe to call before consent
 * — it will not write cookies or localStorage entries while
 * `disable_persistence` is true.
 */
export function initPostHog(options: InitOptions = {}): void {
  if (typeof window === "undefined") return
  if (isInitialized || !isPostHogConfigured()) return

  const { analyticsConsent = false } = options

  posthog.init(POSTHOG_KEY!, {
    api_host: POSTHOG_HOST,
    person_profiles: "identified_only",
    autocapture: false,
    capture_pageview: false,
    capture_pageleave: true,
    persistence: analyticsConsent ? "localStorage+cookie" : "memory",
    disable_persistence: !analyticsConsent,
    disable_session_recording: !analyticsConsent,
    disable_surveys: !analyticsConsent,
    opt_out_capturing_by_default: false,
  })

  isInitialized = true

  if (!analyticsConsent) {
    try {
      posthog.reset()
    } catch {
      // ignore — reset can throw if internal state is partially initialized
    }
  }
}

/**
 * Apply (or revoke) analytics consent on an already-initialized PostHog
 * instance. Prefer this over re-initializing the SDK to avoid double-loading
 * the script tag.
 */
export function applyPostHogConsent(analyticsConsent: boolean): void {
  if (!isInitialized) return
  try {
    if (analyticsConsent) {
      posthog.set_config({
        persistence: "localStorage+cookie",
        disable_persistence: false,
        disable_session_recording: false,
        disable_surveys: false,
      })
      posthog.opt_in_capturing()
    } else {
      posthog.opt_out_capturing()
      posthog.reset()
      posthog.set_config({
        persistence: "memory",
        disable_persistence: true,
        disable_session_recording: true,
        disable_surveys: true,
      })
    }
  } catch {
    // SDK may throw if called before init or in an unusual environment.
  }
}

export function resetPostHog(): void {
  if (!isInitialized) return
  try {
    posthog.opt_out_capturing()
    posthog.reset()
  } catch {
    // ignore
  }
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

  if (!siteSlug) return {}

  const ctx: SiteContext = { site_slug: siteSlug }
  const dataset = (document?.body as HTMLElement | undefined)?.dataset
  if (dataset) {
    const siteName = dataset.siteName?.trim()
    const memorialName = dataset.memorialName?.trim()
    if (siteName) ctx.site_name = siteName
    if (memorialName) ctx.memorial_name = memorialName
  }
  return ctx
}
