"use client"

import Link from "next/link"
import type { ComponentProps, ReactNode } from "react"
import { trackCta } from "@/lib/analytics/cta-tracking"

type CtaLinkProps = ComponentProps<typeof Link> & {
  event: string
  eventProperties?: Record<string, unknown>
  children: ReactNode
}

/**
 * <Link> wrapper that fires a CTA conversion event into the dataLayer + PostHog
 * on click before navigating. Use for top-of-funnel buttons that GA4 / Google
 * Ads should treat as conversions.
 */
export function CtaLink({
  event,
  eventProperties,
  children,
  onClick,
  ...rest
}: CtaLinkProps) {
  return (
    <Link
      {...rest}
      onClick={(e) => {
        trackCta(event, eventProperties)
        onClick?.(e)
      }}
    >
      {children}
    </Link>
  )
}
