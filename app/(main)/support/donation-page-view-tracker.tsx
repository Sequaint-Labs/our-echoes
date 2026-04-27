"use client"

import { useEffect } from "react"

// Client tracker for donations funnel stage 1. Option B chosen: a small
// useEffect ping rather than a server-component log call so we don't pollute
// the dataset with RSC cache hits or internal navigations.
export function DonationPageViewTracker({ path }: { path: string }) {
  useEffect(() => {
    const controller = new AbortController()
    const referrer = typeof document !== "undefined" ? document.referrer || null : null
    fetch("/api/activity/log/page-view", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path, referrer }),
      signal: controller.signal,
      keepalive: true,
    }).catch(() => {
      // Best-effort tracking; never block UX on log failures.
    })
    return () => controller.abort()
  }, [path])

  return null
}
