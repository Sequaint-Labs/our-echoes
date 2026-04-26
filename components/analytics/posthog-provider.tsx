"use client"

import { useEffect, useRef } from "react"
import { usePathname } from "next/navigation"
import { PostHogProvider } from "posthog-js/react"
import posthog from "posthog-js"

import {
  applyPostHogConsent,
  detectBrowserSiteContext,
  initPostHog,
  isPostHogConfigured,
} from "@/lib/analytics/posthog-client"
import { trackPostHogPageview } from "@/lib/analytics/posthog-events"

import { useConsent } from "./consent-provider"

type AppPostHogProviderProps = {
  children: React.ReactNode
}

export function AppPostHogProvider({ children }: AppPostHogProviderProps) {
  const pathname = usePathname()
  const lastTrackedPath = useRef<string | null>(null)
  const { consent } = useConsent()
  const lastAppliedConsent = useRef<boolean | null>(null)

  useEffect(() => {
    if (!isPostHogConfigured()) return
    initPostHog({ analyticsConsent: consent.analytics })
    lastAppliedConsent.current = consent.analytics
    // Intentionally only run once on mount; consent changes are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!isPostHogConfigured()) return
    if (lastAppliedConsent.current === consent.analytics) return
    applyPostHogConsent(consent.analytics)
    lastAppliedConsent.current = consent.analytics
  }, [consent.analytics])

  useEffect(() => {
    if (!isPostHogConfigured()) return
    const query = typeof window === "undefined" ? "" : window.location.search
    const currentPath = query ? `${pathname}${query}` : pathname
    if (!currentPath) return
    if (lastTrackedPath.current === currentPath) return

    lastTrackedPath.current = currentPath
    trackPostHogPageview(detectBrowserSiteContext())
  }, [pathname])

  if (!isPostHogConfigured()) {
    return <>{children}</>
  }

  return <PostHogProvider client={posthog}>{children}</PostHogProvider>
}
