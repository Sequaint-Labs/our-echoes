import "server-only"

import { headers } from "next/headers"

export async function getClientIpFromHeaders(): Promise<string | null> {
  try {
    const headerStore = await headers()
    const forwardedFor = headerStore.get("x-forwarded-for")
    if (forwardedFor) {
      const firstIp = forwardedFor.split(",")[0]?.trim()
      if (firstIp) return firstIp
    }
    const realIp = headerStore.get("x-real-ip")?.trim()
    if (realIp) return realIp
  } catch {
    // Not inside a request context (e.g. unit tests).
  }
  return null
}
