import "server-only"

import { createAdminClient } from "@/lib/supabase/admin"

export type ThemeCatalogItem = {
  id: string
  key: string
  display_name: string
  description: string | null
  is_published: boolean
}

export type ResolvedThemeContext = {
  theme: ThemeCatalogItem
  pinned: boolean
  source: "assignment" | "fallback"
}

const FALLBACK_THEME: ThemeCatalogItem = {
  id: "fallback-legacy-classic",
  key: "legacy-classic",
  display_name: "Legacy Classic",
  description: "Baseline memorial design cloned from the initial Peter Nelson implementation.",
  is_published: true,
}

function isSchemaMissingError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false
  const message = "message" in error && typeof error.message === "string" ? error.message : ""
  const code = "code" in error && typeof error.code === "string" ? error.code : ""
  return (
    code === "PGRST205"
    || message.includes("relation")
    || message.includes("schema cache")
    || message.includes("does not exist")
  )
}

function getAdminClientOrNull() {
  try {
    return createAdminClient()
  } catch {
    return null
  }
}

export async function getThemeCatalogItems(): Promise<ThemeCatalogItem[]> {
  const admin = getAdminClientOrNull()
  if (!admin) return [FALLBACK_THEME]

  const { data, error } = await admin
    .from("theme_catalog")
    .select("id, key, display_name, description, is_published")
    .order("display_name", { ascending: true })

  if (error) {
    if (isSchemaMissingError(error)) return [FALLBACK_THEME]
    throw error
  }

  if (!data || data.length === 0) {
    return [FALLBACK_THEME]
  }

  return data
}

export async function getResolvedThemeForSite(siteId: string | null): Promise<ResolvedThemeContext> {
  const admin = getAdminClientOrNull()
  if (!admin || !siteId) {
    return {
      theme: FALLBACK_THEME,
      pinned: true,
      source: "fallback",
    }
  }

  const { data: assignment, error: assignmentError } = await admin
    .from("site_theme_assignments")
    .select("theme_id, pinned")
    .eq("site_id", siteId)
    .maybeSingle()

  if (assignmentError) {
    if (isSchemaMissingError(assignmentError)) {
      return {
        theme: FALLBACK_THEME,
        pinned: true,
        source: "fallback",
      }
    }
    throw assignmentError
  }

  if (!assignment?.theme_id) {
    return {
      theme: FALLBACK_THEME,
      pinned: true,
      source: "fallback",
    }
  }

  const { data: theme, error: themeError } = await admin
    .from("theme_catalog")
    .select("id, key, display_name, description, is_published")
    .eq("id", assignment.theme_id)
    .maybeSingle()

  if (themeError) {
    if (isSchemaMissingError(themeError)) {
      return {
        theme: FALLBACK_THEME,
        pinned: Boolean(assignment.pinned),
        source: "fallback",
      }
    }
    throw themeError
  }

  if (!theme) {
    return {
      theme: FALLBACK_THEME,
      pinned: Boolean(assignment.pinned),
      source: "fallback",
    }
  }

  return {
    theme,
    pinned: Boolean(assignment.pinned),
    source: "assignment",
  }
}

export function getFallbackTheme(): ThemeCatalogItem {
  return FALLBACK_THEME
}
