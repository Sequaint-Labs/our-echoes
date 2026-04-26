"use client"

import { useConsent } from "./consent-provider"

type CookiePreferencesLinkProps = {
  className?: string
  children?: React.ReactNode
}

export function CookiePreferencesLink({
  className = "hover:text-primary",
  children = "Cookie preferences",
}: CookiePreferencesLinkProps) {
  const { openPreferences } = useConsent()
  return (
    <button
      type="button"
      onClick={openPreferences}
      className={className}
    >
      {children}
    </button>
  )
}
