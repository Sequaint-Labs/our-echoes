import type { MetadataRoute } from "next"
import { createAdminClient } from "@/lib/supabase/admin"
import { CANONICAL_PLATFORM_ORIGIN } from "@/lib/env/site-origin"
import { filterSitemapEligibleSites } from "@/lib/seo/memorial-metadata-core.mjs"

export const dynamic = "force-dynamic"

const PLATFORM_MARKETING_PATHS = [
  { path: "", priority: 1.0, changeFrequency: "weekly" as const },
  { path: "/for-services", priority: 0.8, changeFrequency: "monthly" as const },
  { path: "/our-story", priority: 0.8, changeFrequency: "monthly" as const },
  { path: "/create", priority: 0.9, changeFrequency: "monthly" as const },
  { path: "/support", priority: 0.6, changeFrequency: "monthly" as const },
  { path: "/acceptable-use", priority: 0.4, changeFrequency: "yearly" as const },
  { path: "/privacy-policy", priority: 0.4, changeFrequency: "yearly" as const },
  { path: "/terms-of-service", priority: 0.4, changeFrequency: "yearly" as const },
]

type SitemapSiteRow = {
  id: string
  slug: string
  updated_at: string | null
  created_at: string | null
  is_active: boolean | null
  suspended_at: string | null
  deleted_at: string | null
  published_at: string | null
  access_mode?: string | null
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date()
  const entries: MetadataRoute.Sitemap = PLATFORM_MARKETING_PATHS.map((item) => ({
    url: `${CANONICAL_PLATFORM_ORIGIN}${item.path}`,
    lastModified: now,
    changeFrequency: item.changeFrequency,
    priority: item.priority,
  }))

  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
  } catch {
    return entries
  }

  try {
    const { data: settingRows, error: settingsErr } = await admin
      .from("site_settings")
      .select("site_id, value")
      .eq("key", "search_indexing_enabled")
      .eq("value", "true")

    if (settingsErr || !settingRows || settingRows.length === 0) {
      return entries
    }

    const optedInIds = Array.from(
      new Set(
        settingRows
          .map((row) => (typeof row.site_id === "string" ? row.site_id : null))
          .filter((id): id is string => Boolean(id)),
      ),
    )
    if (optedInIds.length === 0) return entries

    const sitesRes = await admin
      .from("sites")
      .select(
        "id, slug, updated_at, created_at, is_active, suspended_at, deleted_at, published_at, access_mode",
      )
      .in("id", optedInIds)

    let siteData: SitemapSiteRow[] | null = (sitesRes.data as SitemapSiteRow[] | null) ?? null
    let siteError = sitesRes.error

    if (siteError && /access_mode/.test(String(siteError.message ?? ""))) {
      const fallbackRes = await admin
        .from("sites")
        .select("id, slug, updated_at, created_at, is_active, suspended_at, deleted_at, published_at")
        .in("id", optedInIds)
      siteData = (fallbackRes.data ?? []).map((s) => ({ ...s, access_mode: "public" })) as SitemapSiteRow[]
      siteError = fallbackRes.error
    }

    if (siteError || !siteData) return entries

    const eligibleSites = filterSitemapEligibleSites(
      siteData,
      new Set(optedInIds),
    )

    for (const site of eligibleSites) {
      const siteBase = `https://${site.slug}.ourechoes.org`
      const lastModified = site.updated_at
        ? new Date(site.updated_at)
        : site.created_at
          ? new Date(site.created_at)
          : now

      entries.push(
        {
          url: siteBase,
          lastModified,
          changeFrequency: "weekly",
          priority: 0.7,
        },
        {
          url: `${siteBase}/about`,
          lastModified,
          changeFrequency: "monthly",
          priority: 0.5,
        },
        {
          url: `${siteBase}/gallery`,
          lastModified,
          changeFrequency: "weekly",
          priority: 0.6,
        },
        {
          url: `${siteBase}/messages`,
          lastModified,
          changeFrequency: "weekly",
          priority: 0.6,
        },
        {
          url: `${siteBase}/timeline`,
          lastModified,
          changeFrequency: "monthly",
          priority: 0.5,
        },
      )
    }
  } catch {
    return entries
  }

  return entries
}
