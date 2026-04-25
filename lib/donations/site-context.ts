import { FALLBACK_SITE_SLUG, type SiteRecord, getSiteBySlug } from "@/lib/tenancy/site-resolver"
import { getTenantRequestContextFromHeaders } from "@/lib/tenancy/request-context"

const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

function normalizeSlug(value: string | null | undefined): string | null {
  if (!value) return null
  const normalized = value.trim().toLowerCase()
  if (!SLUG_PATTERN.test(normalized)) return null
  return normalized
}

export type DonationSiteResolution = {
  site: SiteRecord
  requestedSlug: string
  source: "request-body" | "tenant-host" | "fallback"
}

export async function resolveDonationSiteFromHeaders(
  requestHeaders: Headers,
  requestedSlug: string | null | undefined,
): Promise<DonationSiteResolution> {
  const normalizedRequestedSlug = normalizeSlug(requestedSlug)
  const tenantContext = getTenantRequestContextFromHeaders(requestHeaders)
  const normalizedTenantSlug = normalizeSlug(tenantContext.tenantSlug)

  const candidates: Array<{ slug: string; source: DonationSiteResolution["source"] }> = []

  if (normalizedRequestedSlug) {
    candidates.push({ slug: normalizedRequestedSlug, source: "request-body" })
  }
  if (normalizedTenantSlug && normalizedTenantSlug !== normalizedRequestedSlug) {
    candidates.push({ slug: normalizedTenantSlug, source: "tenant-host" })
  }
  if (!candidates.some((candidate) => candidate.slug === FALLBACK_SITE_SLUG)) {
    candidates.push({ slug: FALLBACK_SITE_SLUG, source: "fallback" })
  }

  for (const candidate of candidates) {
    const site = await getSiteBySlug(candidate.slug)
    if (site && site.is_active) {
      return {
        site,
        requestedSlug: candidate.slug,
        source: candidate.source,
      }
    }
  }

  throw new Error("No active site could be resolved for donation flow.")
}
