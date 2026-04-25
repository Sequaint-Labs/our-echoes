import "server-only"

import { createAdminClient } from "@/lib/supabase/admin"

export type LayoutVersionCatalogItem = {
  id: string
  key: string
  display_name: string
  description: string | null
  is_published: boolean
}

export type ResolvedLayoutVersionContext = {
  version: LayoutVersionCatalogItem
  previousVersion: LayoutVersionCatalogItem | null
  pinned: boolean
  source: "assignment" | "fallback"
  rollbackAvailable: boolean
}

const FALLBACK_LAYOUT_VERSION: LayoutVersionCatalogItem = {
  id: "fallback-legacy-v1",
  key: "legacy-v1",
  display_name: "Legacy Layout v1",
  description: "Original memorial layout baseline from the cloned single-site design.",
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

export async function getLayoutVersionCatalogItems(): Promise<LayoutVersionCatalogItem[]> {
  const admin = getAdminClientOrNull()
  if (!admin) return [FALLBACK_LAYOUT_VERSION]

  const { data, error } = await admin
    .from("layout_version_catalog")
    .select("id, key, display_name, description, is_published")
    .order("display_name", { ascending: true })

  if (error) {
    if (isSchemaMissingError(error)) return [FALLBACK_LAYOUT_VERSION]
    throw error
  }

  if (!data || data.length === 0) return [FALLBACK_LAYOUT_VERSION]
  return data
}

export async function getResolvedLayoutVersionForSite(
  siteId: string | null,
): Promise<ResolvedLayoutVersionContext> {
  const admin = getAdminClientOrNull()
  if (!admin || !siteId) {
    return {
      version: FALLBACK_LAYOUT_VERSION,
      previousVersion: null,
      pinned: true,
      source: "fallback",
      rollbackAvailable: false,
    }
  }

  const { data: assignment, error: assignmentError } = await admin
    .from("site_layout_version_assignments")
    .select("current_version_id, previous_version_id, pinned")
    .eq("site_id", siteId)
    .maybeSingle()

  if (assignmentError) {
    if (isSchemaMissingError(assignmentError)) {
      return {
        version: FALLBACK_LAYOUT_VERSION,
        previousVersion: null,
        pinned: true,
        source: "fallback",
        rollbackAvailable: false,
      }
    }
    throw assignmentError
  }

  if (!assignment?.current_version_id) {
    return {
      version: FALLBACK_LAYOUT_VERSION,
      previousVersion: null,
      pinned: true,
      source: "fallback",
      rollbackAvailable: false,
    }
  }

  const versionIds = [
    assignment.current_version_id,
    assignment.previous_version_id,
  ].filter((value): value is string => Boolean(value))

  const { data: versions, error: versionsError } = await admin
    .from("layout_version_catalog")
    .select("id, key, display_name, description, is_published")
    .in("id", versionIds)

  if (versionsError) {
    if (isSchemaMissingError(versionsError)) {
      return {
        version: FALLBACK_LAYOUT_VERSION,
        previousVersion: null,
        pinned: Boolean(assignment.pinned),
        source: "fallback",
        rollbackAvailable: false,
      }
    }
    throw versionsError
  }

  const versionMap = new Map<string, LayoutVersionCatalogItem>()
  for (const row of versions ?? []) {
    versionMap.set(row.id, row)
  }

  const currentVersion = versionMap.get(assignment.current_version_id) ?? FALLBACK_LAYOUT_VERSION
  const previousVersion = assignment.previous_version_id
    ? versionMap.get(assignment.previous_version_id) ?? null
    : null

  return {
    version: currentVersion,
    previousVersion,
    pinned: Boolean(assignment.pinned),
    source: currentVersion.id === FALLBACK_LAYOUT_VERSION.id ? "fallback" : "assignment",
    rollbackAvailable: Boolean(previousVersion?.id),
  }
}

export function getFallbackLayoutVersion(): LayoutVersionCatalogItem {
  return FALLBACK_LAYOUT_VERSION
}
