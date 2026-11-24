import type { MetadataRoute } from "next"
import { headers } from "next/headers"
import { createAdminClient } from "@/lib/supabase/admin"
import { CANONICAL_PLATFORM_ORIGIN } from "@/lib/env/site-origin"
import { getTenantRequestContextFromHeaders } from "@/lib/tenancy/request-context"
import { getSiteBySlug } from "@/lib/tenancy/site-resolver"
import { isSiteEligibleForSearchIndexing } from "@/lib/seo/memorial-metadata-core.mjs"

export default async function robots(): Promise<MetadataRoute.Robots> {
  const headerStore = await headers()
  const tenantCtx = getTenantRequestContextFromHeaders(headerStore)

  if (tenantCtx.tenantSlug) {
    const site = await getSiteBySlug(tenantCtx.tenantSlug)
    let searchIndexingEnabled = false
    if (site) {
      try {
        const admin = createAdminClient()
        const { data } = await admin
          .from("site_settings")
          .select("value")
          .eq("site_id", site.id)
          .eq("key", "search_indexing_enabled")
          .maybeSingle()
        searchIndexingEnabled = String(data?.value ?? "").trim().toLowerCase() === "true"
      } catch {
        searchIndexingEnabled = false
      }
    }

    if (!isSiteEligibleForSearchIndexing(site, searchIndexingEnabled)) {
      return {
        rules: {
          userAgent: "*",
          disallow: "/",
        },
      }
    }

    return {
      rules: {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin/", "/platform-admin/", "/api/", "/auth/", "/my-contributions"],
      },
      sitemap: `${CANONICAL_PLATFORM_ORIGIN}/sitemap.xml`,
    }
  }

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin/", "/platform-admin/", "/api/", "/auth/", "/my-contributions"],
    },
    sitemap: `${CANONICAL_PLATFORM_ORIGIN}/sitemap.xml`,
  }
}
