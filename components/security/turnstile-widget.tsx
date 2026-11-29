"use client"

import { useEffect, useRef } from "react"

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string
          callback?: (token: string) => void
          "expired-callback"?: () => void
          "error-callback"?: () => void
          theme?: "light" | "dark" | "auto"
        },
      ) => string
      remove?: (widgetId: string) => void
      reset?: (widgetId?: string) => void
    }
  }
}

const TURNSTILE_SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"

type TurnstileWidgetProps = {
  onTokenChange: (token: string | null) => void
  className?: string
  resetNonce?: number
}

export function TurnstileWidget({
  onTokenChange,
  className,
  resetNonce = 0,
}: TurnstileWidgetProps) {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || ""
  const containerRef = useRef<HTMLDivElement | null>(null)
  const widgetIdRef = useRef<string | null>(null)
  const callbackRef = useRef(onTokenChange)
  callbackRef.current = onTokenChange

  useEffect(() => {
    if (!siteKey) return
    let cancelled = false

    const mountWidget = () => {
      if (cancelled || !containerRef.current || !window.turnstile) return
      if (widgetIdRef.current && window.turnstile.remove) {
        try {
          window.turnstile.remove(widgetIdRef.current)
        } catch {
          // Ignore cleanup failure
        }
        widgetIdRef.current = null
      }
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        theme: "light",
        callback: (token: string) => callbackRef.current(token),
        "expired-callback": () => callbackRef.current(null),
        "error-callback": () => callbackRef.current(null),
      })
    }

    if (window.turnstile) {
      mountWidget()
    } else {
      let script = document.querySelector<HTMLScriptElement>(
        `script[src="${TURNSTILE_SCRIPT_SRC}"]`,
      )
      if (!script) {
        script = document.createElement("script")
        script.src = TURNSTILE_SCRIPT_SRC
        script.async = true
        script.defer = true
        document.head.appendChild(script)
      }
      const handleLoad = () => mountWidget()
      script.addEventListener("load", handleLoad)
      return () => {
        cancelled = true
        script?.removeEventListener("load", handleLoad)
        if (widgetIdRef.current && window.turnstile?.remove) {
          try {
            window.turnstile.remove(widgetIdRef.current)
          } catch {
            // Ignore cleanup failure
          }
          widgetIdRef.current = null
        }
      }
    }

    return () => {
      cancelled = true
      if (widgetIdRef.current && window.turnstile?.remove) {
        try {
          window.turnstile.remove(widgetIdRef.current)
        } catch {
          // Ignore cleanup failure
        }
        widgetIdRef.current = null
      }
    }
  }, [siteKey])

  useEffect(() => {
    if (!siteKey || !resetNonce) return
    if (widgetIdRef.current && window.turnstile?.reset) {
      try {
        window.turnstile.reset(widgetIdRef.current)
        callbackRef.current(null)
      } catch {
        // Ignore reset failure
      }
    }
  }, [siteKey, resetNonce])

  if (!siteKey) return null

  return <div ref={containerRef} className={className} />
}
