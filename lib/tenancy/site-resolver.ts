import "server-only"

import { createAdminClient } from "@/lib/supabase/admin"
import { headers } from "next/headers"
import { getTenantRequestContextFromHeaders } from "./request-context"

export const FALLBACK_SITE_SLUG = "legacy"

const SITE_SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

type SearchParamsInput = Record<string, string | string[] | undefined>
type SearchParamsSource = SearchParamsInput | Promise<SearchParamsInput> | undefined

export type SiteRecord = {
  id: string
  slug: string
  name: string
  is_active: boolean
}

export type SiteResolutionResult = {
  requestedSlug: string | null
  site: SiteRecord | null
  source: "tenant-host" | "query-param" | "platform-scope"
}

function normalizeSiteSlug(raw: string | null | undefined): string | null {
  if (!raw) return null
  const slug = raw.trim().toLowerCase()
  if (!SITE_SLUG_PATTERN.test(slug)) return null
  return slug
}

function getFirstSearchParamValue(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}

function isMissingRelationError(error: unknown): boolean {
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

export async function getRequestedSiteSlug(
  searchParams?: SearchParamsSource,
): Promise<{ slug: string | null; source: SiteResolutionResult["source"] }> {
  const resolvedSearchParams = searchParams ? await searchParams : undefined
  const headerStore = await headers()
  const requestContext = getTenantRequestContextFromHeaders(headerStore)
  const tenantSlug = normalizeSiteSlug(requestContext.tenantSlug)

  if (tenantSlug) {
    return { slug: tenantSlug, source: "tenant-host" }
  }

  const requestedFromQuery = normalizeSiteSlug(
    getFirstSearchParamValue(resolvedSearchParams?.site),
  )
  if (requestedFromQuery) {
    return { slug: requestedFromQuery, source: "query-param" }
  }

  return { slug: null, source: "platform-scope" }
}

export async function getSiteBySlug(slug: string | null): Promise<SiteRecord | null> {
  if (!slug) return null
  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
  } catch {
    return null
  }
  const { data, error } = await admin
    .from("sites")
    .select("id, slug, name, is_active")
    .eq("slug", slug)
    .maybeSingle()

  if (error) {
    if (isMissingRelationError(error)) {
      return null
    }
    throw error
  }

  return data
}

export async function resolveCurrentSite(
  searchParams?: SearchParamsSource,
): Promise<SiteResolutionResult> {
  const { slug, source } = await getRequestedSiteSlug(searchParams)
  const site = await getSiteBySlug(slug)
  return {
    requestedSlug: slug,
    site,
    source,
  }
}
