"use client"

import { useEffect } from "react"
import posthog from "posthog-js"
import type { User } from "@supabase/supabase-js"

import { isPostHogConfigured } from "@/lib/analytics/posthog-client"
import { resetPostHogSiteGroupMemo } from "@/lib/analytics/posthog-events"
import { createClient } from "@/lib/supabase/client"

import { useConsent } from "./consent-provider"

/**
 * Bridges Supabase auth state into PostHog person profiles.
 *
 * - On sign-in / token refresh: calls posthog.identify(user.id, { email, name }).
 * - On sign-out: calls posthog.reset() so the next anonymous visitor isn't
 *   conflated with the previous person.
 * - Only runs when analytics consent has been granted; before consent the SDK
 *   is in opt-out mode and identify would be a silent no-op anyway, but this
 *   keeps things explicit and avoids queuing identify calls in memory.
 */
export function PostHogIdentify() {
  const { consent } = useConsent()
  const analyticsConsent = consent.analytics

  useEffect(() => {
    if (!isPostHogConfigured()) return
    if (!analyticsConsent) return

    const supabase = createClient()
    let cancelled = false

    function applyUser(user: User | null) {
      if (cancelled) return
      if (!user) {
        try {
          posthog.reset()
          resetPostHogSiteGroupMemo()
        } catch {
          // ignore
        }
        return
      }
      const meta = user.user_metadata ?? {}
      const fullName =
        typeof meta.full_name === "string"
          ? meta.full_name
          : typeof meta.name === "string"
            ? meta.name
            : null
      try {
        posthog.identify(user.id, {
          email: user.email ?? undefined,
          name: fullName ?? undefined,
        })
      } catch {
        // ignore — identify can throw if the SDK isn't fully booted yet
      }
    }

    supabase.auth.getUser().then(({ data }) => applyUser(data.user))

    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        applyUser(null)
        return
      }
      if (
        event === "SIGNED_IN" ||
        event === "TOKEN_REFRESHED" ||
        event === "USER_UPDATED"
      ) {
        applyUser(session?.user ?? null)
      }
    })

    return () => {
      cancelled = true
      subscription.subscription.unsubscribe()
    }
  }, [analyticsConsent])

  return null
}
