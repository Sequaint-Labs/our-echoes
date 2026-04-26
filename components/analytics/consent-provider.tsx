"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react"

import {
  readStoredConsent,
  writeStoredConsent,
  type ConsentChoice,
} from "@/lib/analytics/consent"

type ConsentState = ConsentChoice & {
  resolved: boolean
}

type ConsentContextValue = {
  consent: ConsentState
  setConsent: (next: Partial<ConsentChoice>) => void
  acceptAll: () => void
  rejectAll: () => void
  openPreferences: () => void
  closePreferences: () => void
  preferencesOpen: boolean
}

const DEFAULT_STATE: ConsentState = {
  analytics: false,
  marketing: false,
  resolved: false,
}

const ConsentContext = createContext<ConsentContextValue | null>(null)

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

function ensureGtag(): ((...args: unknown[]) => void) | null {
  if (typeof window === "undefined") return null
  window.dataLayer = window.dataLayer || []
  if (!window.gtag) {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer!.push(args)
    }
  }
  return window.gtag ?? null
}

function pushConsentUpdate(state: ConsentChoice) {
  const gtag = ensureGtag()
  if (!gtag) return
  gtag("consent", "update", {
    analytics_storage: state.analytics ? "granted" : "denied",
    ad_storage: state.marketing ? "granted" : "denied",
    ad_user_data: state.marketing ? "granted" : "denied",
    ad_personalization: state.marketing ? "granted" : "denied",
  })
}

function readInitialConsent(): ConsentState {
  if (typeof window === "undefined") return DEFAULT_STATE
  try {
    const stored = readStoredConsent()
    if (stored) {
      return {
        analytics: stored.analytics,
        marketing: stored.marketing,
        resolved: true,
      }
    }
  } catch {
    // ignore — fall through to default
  }
  return DEFAULT_STATE
}

export function ConsentProvider({ children }: { children: React.ReactNode }) {
  // Read the stored consent synchronously on the client so the source of truth
  // is the cookie/localStorage, not a transient `useEffect` hydration. This
  // makes the provider robust against parent remounts (HMR, layout recompiles,
  // route-group transitions) which would otherwise reset `resolved` to false
  // and re-show the banner — and could swallow click-driven state updates if a
  // remount happened between click and commit.
  const [consent, setConsentState] = useState<ConsentState>(readInitialConsent)
  const [preferencesOpen, setPreferencesOpen] = useState(false)

  useEffect(() => {
    if (consent.resolved) {
      try {
        pushConsentUpdate(consent)
      } catch {
        // gtag may be unavailable; not fatal.
      }
    } else {
      // Make sure dataLayer/gtag exist even if the default consent snippet has
      // not yet run.
      ensureGtag()
    }
    // Run only on mount; subsequent updates are pushed inside `persist`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const persist = useCallback((partial: Partial<ConsentChoice>) => {
    setConsentState((prev) => {
      const next: ConsentState = {
        analytics: partial.analytics ?? prev.analytics,
        marketing: partial.marketing ?? prev.marketing,
        resolved: true,
      }
      // Side effects must never throw out of the updater, otherwise React
      // discards the new state and the banner appears stuck.
      try {
        writeStoredConsent({ analytics: next.analytics, marketing: next.marketing })
      } catch {
        // Cookie/localStorage may be blocked; consent still applies in-memory.
      }
      try {
        pushConsentUpdate(next)
      } catch {
        // gtag may be unavailable; not fatal.
      }
      return next
    })
  }, [])

  const value = useMemo<ConsentContextValue>(() => {
    return {
      consent,
      setConsent: persist,
      acceptAll: () => {
        persist({ analytics: true, marketing: true })
        setPreferencesOpen(false)
      },
      rejectAll: () => {
        persist({ analytics: false, marketing: false })
        setPreferencesOpen(false)
      },
      openPreferences: () => setPreferencesOpen(true),
      closePreferences: () => setPreferencesOpen(false),
      preferencesOpen,
    }
  }, [consent, persist, preferencesOpen])

  return <ConsentContext.Provider value={value}>{children}</ConsentContext.Provider>
}

export function useConsent(): ConsentContextValue {
  const ctx = useContext(ConsentContext)
  if (!ctx) {
    throw new Error("useConsent must be used within a ConsentProvider")
  }
  return ctx
}
