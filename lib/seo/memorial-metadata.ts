import "server-only"

import type { Metadata } from "next"
import { createAdminClient } from "@/lib/supabase/admin"
import { getSiteOrigin } from "@/lib/env/site-origin"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import {
  buildMemorialMetadata,
  isSiteSafeForPublicUnfurl,
} from "./memorial-metadata-core.mjs"

export type MemorialMetadataRoute = "/" | "/about" | "/gallery" | "/messages" | "/timeline"

type SearchParamsInput = Record<string, string | string[] | undefined>
type SearchParamsSource = SearchParamsInput | Promise<SearchParamsInput> | undefined

async function getSearchIndexingFlag(siteId: string): Promise<boolean> {
  try {
    const admin = createAdminClient()
    const { data, error } = await admin
      .from("site_settings")
      .select("value")
      .eq("site_id", siteId)
      .eq("key", "search_indexing_enabled")
      .maybeSingle()
    if (error || !data) return false
    return String(data.value ?? "").trim().toLowerCase() === "true"
  } catch {
    return false
  }
}

export async function resolveMemorialPageMetadata(
  route: MemorialMetadataRoute,
  searchParams?: SearchParamsSource,
): Promise<Metadata> {
  const siteContext = await resolveCurrentSite(searchParams)
  const siteOrigin = getSiteOrigin()

  if (!siteContext.site) {
    return buildMemorialMetadata({
      route,
      site: null,
      basics: null,
      searchIndexingEnabled: false,
      siteOrigin,
    }) as Metadata
  }

  if (!isSiteSafeForPublicUnfurl(siteContext.site)) {
    return buildMemorialMetadata({
      route,
      site: siteContext.site,
      basics: null,
      searchIndexingEnabled: false,
      siteOrigin,
    }) as Metadata
  }

  const [basics, searchIndexingEnabled] = await Promise.all([
    getMemorialBasics(siteContext.site.id),
    getSearchIndexingFlag(siteContext.site.id),
  ])

  return buildMemorialMetadata({
    route,
    site: siteContext.site,
    basics,
    searchIndexingEnabled,
    siteOrigin,
  }) as Metadata
}
