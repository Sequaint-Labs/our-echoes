"use client"

import { useEffect } from "react"

import { getGtmId } from "./gtm"

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

const GTM_LOADER_ID = "gtm-loader"

function applyConsentDefaults() {
  window.dataLayer = window.dataLayer || []
  if (!window.gtag) {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer!.push(args)
    }
  }

  window.gtag("consent", "default", {
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    analytics_storage: "denied",
    functionality_storage: "granted",
    security_storage: "granted",
    wait_for_update: 500,
  })
  window.gtag("set", "url_passthrough", true)
  window.gtag("set", "ads_data_redaction", true)
}

function ensureGtmLoader(gtmId: string) {
  if (document.getElementById(GTM_LOADER_ID)) return
  const loader = document.createElement("script")
  loader.id = GTM_LOADER_ID
  loader.async = true
  loader.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmId)}`
  document.head.appendChild(loader)
}

/**
 * Next.js 16 / React 19 surfaces runtime warnings for script tags rendered as
 * React nodes. Inject GTM imperatively to keep consent defaults and loader
 * ordering while avoiding rendered <script> elements in the component tree.
 */
export function GoogleTagManagerScripts() {
  const gtmId = getGtmId()

  useEffect(() => {
    if (!gtmId) return
    applyConsentDefaults()
    ensureGtmLoader(gtmId)
  }, [gtmId])

  return null
}
