"use client"

import { Suspense, useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import { ArrowLeft } from "lucide-react"

const VALID_SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/

function buildTenantReturnHref(slug: string, currentHost: string): string {
  if (/^localhost(:\d+)?$/i.test(currentHost) || currentHost.includes(".localhost")) {
    const port = currentHost.includes(":") ? currentHost.split(":")[1] : "3000"
    return `http://${slug}.localhost:${port}/`
  }
  return `https://${slug}.ourechoes.org/`
}

function MemorialReturnBannerInner() {
  const searchParams = useSearchParams()
  const rawFrom = (searchParams?.get("from") ?? "").trim().toLowerCase()
  const [host, setHost] = useState("")

  useEffect(() => {
    if (typeof window !== "undefined") {
      setHost(window.location.host)
    }
  }, [])

  if (!rawFrom || !VALID_SLUG_RE.test(rawFrom)) {
    return null
  }

  const href = buildTenantReturnHref(rawFrom, host)

  return (
    <div className="border-b border-gold/25 bg-secondary/45 px-4 py-2 text-xs text-muted-foreground">
      <div className="container mx-auto flex max-w-6xl items-center justify-between gap-2">
        <a
          href={href}
          className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Return to {rawFrom}.OurEchoes.org</span>
        </a>
        <span className="hidden sm:inline text-muted-foreground/80">
          Viewing OurEchoes.org platform information
        </span>
      </div>
    </div>
  )
}

export function MemorialReturnBanner() {
  return (
    <Suspense fallback={null}>
      <MemorialReturnBannerInner />
    </Suspense>
  )
}
