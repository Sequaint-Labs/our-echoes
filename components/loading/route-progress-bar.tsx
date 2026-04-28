"use client"

import { usePathname, useSearchParams } from "next/navigation"
import { useEffect, useMemo, useRef, useState } from "react"
import { cn } from "@/lib/utils"

const HIDE_DELAY_MS = 180

function parseUrl(url: string): URL | null {
  try {
    return new URL(url, window.location.href)
  } catch {
    return null
  }
}

export function RouteProgressBar() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [active, setActive] = useState(false)
  const [progress, setProgress] = useState(0)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const hideRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const routeKey = useMemo(() => {
    const query = searchParams.toString()
    return query ? `${pathname}?${query}` : pathname
  }, [pathname, searchParams])

  const clearTimers = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
    if (hideRef.current) {
      clearTimeout(hideRef.current)
      hideRef.current = null
    }
  }

  const begin = () => {
    clearTimers()
    setActive(true)
    setProgress(16)
    intervalRef.current = setInterval(() => {
      setProgress((value) => Math.min(88, value + (100 - value) * 0.08))
    }, 80)
  }

  const complete = () => {
    clearTimers()
    setProgress(100)
    hideRef.current = setTimeout(() => {
      setActive(false)
      setProgress(0)
    }, HIDE_DELAY_MS)
  }

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const target = event.target as HTMLElement | null
      const anchor = target?.closest("a[href]")
      if (!anchor) return
      const href = anchor.getAttribute("href")
      if (!href || href.startsWith("#")) return
      const url = parseUrl(href)
      if (!url) return
      if (url.origin !== window.location.origin) return
      const next = `${url.pathname}${url.search}`
      if (next === `${window.location.pathname}${window.location.search}`) return
      begin()
    }

    const onSubmit = (event: SubmitEvent) => {
      const form = event.target as HTMLFormElement | null
      if (!form || !form.action) return
      const url = parseUrl(form.action)
      if (!url || url.origin !== window.location.origin) return
      begin()
    }

    document.addEventListener("click", onClick, true)
    document.addEventListener("submit", onSubmit, true)
    return () => {
      document.removeEventListener("click", onClick, true)
      document.removeEventListener("submit", onSubmit, true)
      clearTimers()
    }
  }, [])

  useEffect(() => {
    complete()
  }, [routeKey])

  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none fixed inset-x-0 top-0 z-[70] h-0.5 bg-transparent transition-opacity duration-150",
        active ? "opacity-100" : "opacity-0",
      )}
    >
      <div
        className="h-full bg-primary/90 shadow-[0_0_10px_rgba(146,95,42,0.45)] motion-reduce:transition-none"
        style={{
          width: `${progress}%`,
          transition: "width 120ms linear",
        }}
      />
    </div>
  )
}
