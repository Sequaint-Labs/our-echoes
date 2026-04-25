"use client"

import { useEffect, useRef } from "react"
import { usePathname } from "next/navigation"
import { PostHogProvider } from "posthog-js/react"
import posthog from "posthog-js"
import {
  detectBrowserSiteContext,
  initPostHog,
  isPostHogConfigured,
} from "@/lib/analytics/posthog-client"
import { trackPostHogPageview } from "@/lib/analytics/posthog-events"

type AppPostHogProviderProps = {
  children: React.ReactNode
}

export function AppPostHogProvider({ children }: AppPostHogProviderProps) {
  const pathname = usePathname()
  const lastTrackedPath = useRef<string | null>(null)

  useEffect(() => {
    if (!isPostHogConfigured()) return
    initPostHog()
  }, [])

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
