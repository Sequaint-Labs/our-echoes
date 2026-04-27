import "server-only"

import { createAdminClient } from "@/lib/supabase/admin"
import {
  themeToCssRuleBody,
  validateThemeShape,
} from "./palette-core.mjs"

export type SiteTheme = {
  preset: string
  tokens: {
    primary: string
    background: string
    card: string
    muted: string
    border: string
    foreground: string
    accent: string
    gold: string
  }
}

function isMissingThemeColumn(error: unknown): boolean {
  if (!error || typeof error !== "object") return false
  const message = "message" in error && typeof (error as { message?: unknown }).message === "string"
    ? ((error as { message: string }).message)
    : ""
  return /column.*"?theme"?.*does not exist/i.test(message)
}

/**
 * Read the persisted theme for a site, or null if the site uses the
 * platform default. Tolerates the column being absent on older
 * databases (returns null until the migration is applied).
 */
export async function getSiteTheme(siteId: string | null | undefined): Promise<SiteTheme | null> {
  if (!siteId) return null
  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
  } catch {
    return null
  }
  const { data, error } = await admin
    .from("sites")
    .select("theme")
    .eq("id", siteId)
    .maybeSingle()
  if (error) {
    if (isMissingThemeColumn(error)) return null
    return null
  }
  if (!data) return null
  const validated = validateThemeShape((data as { theme: unknown }).theme) as
    | { ok: true; theme: SiteTheme | null }
    | { ok: false; error: string }
  if (!validated.ok) return null
  return validated.theme ?? null
}

/**
 * Build a tiny `<style>` HTML string that overrides the platform's
 * :root CSS variables for a single request. Returns an empty string
 * when there's no theme to apply.
 */
export function applyThemeToHtml(theme: SiteTheme | null | undefined): { style: string } {
  if (!theme) return { style: "" }
  const body = themeToCssRuleBody(theme)
  if (!body) return { style: "" }
  // No user-supplied content reaches this string — values are validated
  // hex colors and the keys are a closed set. Safe to inline.
  return { style: `:root{${body}}` }
}
