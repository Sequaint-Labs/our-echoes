"use client"

import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Switch } from "@/components/ui/switch"

import { useConsent } from "./consent-provider"

export function ConsentPreferencesDialog() {
  const {
    consent,
    preferencesOpen,
    closePreferences,
    setConsent,
    acceptAll,
    rejectAll,
  } = useConsent()

  const [analytics, setAnalytics] = useState(consent.analytics)
  const [marketing, setMarketing] = useState(consent.marketing)

  useEffect(() => {
    if (preferencesOpen) {
      setAnalytics(consent.analytics)
      setMarketing(consent.marketing)
    }
  }, [preferencesOpen, consent.analytics, consent.marketing])

  return (
    <Dialog
      open={preferencesOpen}
      onOpenChange={(open) => {
        if (!open) closePreferences()
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Cookie preferences</DialogTitle>
          <DialogDescription>
            Choose which categories of cookies and analytics OurEchoes.org may use on this browser.
            You can change these preferences at any time from the footer.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="flex items-start justify-between gap-4 rounded-md border p-3">
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">Essential</p>
              <p className="text-xs text-muted-foreground">
                Required for authentication, security, and basic site functionality. Always on.
              </p>
            </div>
            <Switch checked disabled aria-label="Essential cookies (always on)" />
          </div>

          <div className="flex items-start justify-between gap-4 rounded-md border p-3">
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">
                Analytics (Google Analytics, PostHog)
              </p>
              <p className="text-xs text-muted-foreground">
                Aggregated usage metrics that help us understand how families use the platform.
                Until you turn this on, Google Analytics runs in cookieless / redacted mode and
                PostHog uses memory-only storage with no persistent identifiers.
              </p>
            </div>
            <Switch
              checked={analytics}
              onCheckedChange={setAnalytics}
              aria-label="Analytics cookies"
            />
          </div>

          <div className="flex items-start justify-between gap-4 rounded-md border p-3">
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">Marketing</p>
              <p className="text-xs text-muted-foreground">
                We don&apos;t show ads — kept off by default. Reserved for future, opt-in only use.
              </p>
            </div>
            <Switch
              checked={marketing}
              onCheckedChange={setMarketing}
              aria-label="Marketing cookies"
            />
          </div>
        </div>

        <DialogFooter className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <div className="flex gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={rejectAll}>
              Reject non-essential
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={acceptAll}>
              Accept all
            </Button>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setConsent({ analytics, marketing })
              closePreferences()
            }}
          >
            Save preferences
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
