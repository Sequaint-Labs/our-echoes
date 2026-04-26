"use client"

import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { useConsent } from "./consent-provider"

export function ConsentBanner() {
  const { consent, acceptAll, rejectAll, openPreferences } = useConsent()
  // Defer rendering until after mount so SSR (which can't read the consent
  // cookie from a client-only store) never disagrees with the post-hydration
  // truth read synchronously in the provider's state initializer.
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    setMounted(true)
  }, [])

  if (!mounted || consent.resolved) return null

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label="Cookie and analytics consent"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-gold/30 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80"
    >
      <div className="container mx-auto flex max-w-5xl flex-col gap-4 px-4 py-4 md:flex-row md:items-center md:justify-between md:gap-6">
        <div className="space-y-1 text-sm text-muted-foreground">
          <p className="text-base font-semibold text-foreground">We value your privacy</p>
          <p>
            OurEchoes.org uses cookies to keep memorial sites running smoothly and to understand how
            families use the platform. We use Google Analytics and PostHog for anonymous, aggregated
            usage metrics. You can accept all, reject non-essential, or choose specifically below.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center md:shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={rejectAll}
          >
            Reject non-essential
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={openPreferences}
          >
            Manage preferences
          </Button>
          <Button type="button" size="sm" onClick={acceptAll}>
            Accept all
          </Button>
        </div>
      </div>
    </div>
  )
}
