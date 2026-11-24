import { revalidateTag } from "next/cache"
import { createClient } from "@supabase/supabase-js"
import { normalizeCustomHostname } from "./custom-domains-core.mjs"

export const CUSTOM_DOMAINS_CACHE_TAG = "custom-domains"
const DOMAIN_CACHE_TTL_MS = 30_000

export type DnsInstructionRecord = {
  type: "A" | "CNAME" | "TXT" | string
  name: string
  fqdn: string
  value: string
  purpose: "routing" | "verification" | string
}

export type SiteDomainRecord = {
  id: string
  site_id: string
  hostname: string
  is_primary: boolean
  status: "pending_dns" | "verifying" | "active" | "error"
  verification_token: string
  verification_records: DnsInstructionRecord[]
  error_message: string | null
  verified_at: string | null
  last_checked_at: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

type CacheEntry<T> = {
  value: T
  expiresAt: number
}

const hostnameToSlugCache = new Map<string, CacheEntry<string | null>>()
const slugToPrimaryHostnameCache = new Map<string, CacheEntry<string | null>>()

function getLookupClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return null
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

function isMissingRelationError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false
  const message = "message" in error && typeof error.message === "string" ? error.message : ""
  const code = "code" in error && typeof error.code === "string" ? error.code : ""
  return (
    code === "PGRST205"
    || code === "42P01"
    || message.includes("site_domains")
    || message.includes("schema cache")
    || message.includes("does not exist")
  )
}

export async function resolveCustomDomainToSlug(
  rawHostname: string | null | undefined,
): Promise<string | null> {
  if (!rawHostname) return null
  const normalized = normalizeCustomHostname(rawHostname)
  if (!normalized.ok) return null
  const hostname = normalized.hostname

  const now = Date.now()
  const cached = hostnameToSlugCache.get(hostname)
  if (cached && cached.expiresAt > now) {
    return cached.value
  }

  const client = getLookupClient()
  if (!client) return null

  const { data, error } = await client
    .from("site_domains")
    .select("hostname, status, sites!inner(slug, deleted_at)")
    .eq("hostname", hostname)
    .eq("status", "active")
    .maybeSingle()

  if (error) {
    if (!isMissingRelationError(error)) {
      console.error("[domains/resolve] failed to resolve custom domain:", error.message)
    }
    hostnameToSlugCache.set(hostname, { value: null, expiresAt: now + 5_000 })
    return null
  }

  const siteRef = Array.isArray(data?.sites) ? data?.sites[0] : data?.sites
  const slug =
    siteRef && !siteRef.deleted_at && typeof siteRef.slug === "string"
      ? siteRef.slug
      : null

  hostnameToSlugCache.set(hostname, { value: slug, expiresAt: now + DOMAIN_CACHE_TTL_MS })
  return slug
}

export async function resolvePrimaryCustomDomainForSlug(
  rawSlug: string | null | undefined,
): Promise<string | null> {
  const slug = typeof rawSlug === "string" ? rawSlug.trim().toLowerCase() : ""
  if (!slug) return null

  const now = Date.now()
  const cached = slugToPrimaryHostnameCache.get(slug)
  if (cached && cached.expiresAt > now) {
    return cached.value
  }

  const client = getLookupClient()
  if (!client) return null

  const { data, error } = await client
    .from("site_domains")
    .select("hostname, sites!inner(slug, deleted_at, suspended_at, is_active)")
    .eq("status", "active")
    .eq("is_primary", true)
    .eq("sites.slug", slug)
    .maybeSingle()

  if (error) {
    if (!isMissingRelationError(error)) {
      console.error("[domains/resolve] failed to resolve primary domain:", error.message)
    }
    slugToPrimaryHostnameCache.set(slug, { value: null, expiresAt: now + 5_000 })
    return null
  }

  const siteRef = Array.isArray(data?.sites) ? data?.sites[0] : data?.sites
  const activeSite =
    siteRef
    && !siteRef.deleted_at
    && !siteRef.suspended_at
    && siteRef.is_active !== false
  const primaryHostname =
    activeSite && typeof data?.hostname === "string" ? data.hostname : null

  slugToPrimaryHostnameCache.set(slug, {
    value: primaryHostname,
    expiresAt: now + DOMAIN_CACHE_TTL_MS,
  })
  return primaryHostname
}

export async function listSiteDomains(siteId: string): Promise<SiteDomainRecord[]> {
  if (!siteId) return []
  const client = getLookupClient()
  if (!client) return []

  const { data, error } = await client
    .from("site_domains")
    .select("*")
    .eq("site_id", siteId)
    .order("is_primary", { ascending: false })
    .order("created_at", { ascending: true })

  if (error) {
    if (!isMissingRelationError(error)) {
      console.error("[domains/resolve] failed to list site domains:", error.message)
    }
    return []
  }

  return ((data ?? []) as SiteDomainRecord[]).map((row) => ({
    ...row,
    verification_records: Array.isArray(row.verification_records)
      ? row.verification_records
      : [],
  }))
}

export type PlatformSiteDomainRow = SiteDomainRecord & {
  siteSlug: string | null
  siteName: string | null
}

export async function listAllSiteDomains(): Promise<PlatformSiteDomainRow[]> {
  const client = getLookupClient()
  if (!client) return []

  const { data, error } = await client
    .from("site_domains")
    .select("*, sites(id, slug, name)")
    .order("created_at", { ascending: false })

  if (error) {
    if (!isMissingRelationError(error)) {
      console.error("[domains/resolve] failed to list all site domains:", error.message)
    }
    return []
  }

  return ((data ?? []) as Array<SiteDomainRecord & { sites?: unknown }>).map((row) => {
    const rawSite = row.sites
    const siteObj = Array.isArray(rawSite) ? rawSite[0] : rawSite
    const rec = siteObj && typeof siteObj === "object" ? (siteObj as Record<string, unknown>) : null
    return {
      ...row,
      verification_records: Array.isArray(row.verification_records)
        ? row.verification_records
        : [],
      siteSlug: typeof rec?.slug === "string" ? rec.slug : null,
      siteName: typeof rec?.name === "string" ? rec.name : null,
    }
  })
}

export function clearCustomDomainMemoryCache() {
  hostnameToSlugCache.clear()
  slugToPrimaryHostnameCache.clear()
}

export function invalidateCustomDomainCache(opts?: {
  hostname?: string | null
  siteSlug?: string | null
}) {
  clearCustomDomainMemoryCache()
  try {
    revalidateTag(CUSTOM_DOMAINS_CACHE_TAG, { expire: 0 })
    if (opts?.hostname) {
      revalidateTag(`custom-domain:${opts.hostname.toLowerCase()}`, { expire: 0 })
    }
    if (opts?.siteSlug) {
      revalidateTag(`site-primary-domain:${opts.siteSlug.toLowerCase()}`, { expire: 0 })
    }
  } catch {
    // revalidateTag is a no-op outside Next.js request/action execution contexts.
  }
}
