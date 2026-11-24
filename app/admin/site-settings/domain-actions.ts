"use server"

import { revalidatePath } from "next/cache"
import { logActivity } from "@/lib/activity-log"
import {
  addCustomDomainWithDeps,
  removeCustomDomainWithDeps,
  setPrimaryCustomDomainWithDeps,
  verifyCustomDomainWithDeps,
} from "@/lib/domains/custom-domains-core.mjs"
import {
  invalidateCustomDomainCache,
  type SiteDomainRecord,
} from "@/lib/domains/resolve-custom-domain"
import { createVercelDomainsAdapter } from "@/lib/domains/vercel-domains"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"

export type DomainMutationResult =
  | {
      ok: true
      domain: SiteDomainRecord
      siteSlug: string
    }
  | {
      ok: false
      error: string
      code?: string
    }

export type RemoveDomainResult =
  | {
      ok: true
      removedHostname: string
      siteSlug: string
    }
  | {
      ok: false
      error: string
      code?: string
    }

function revalidateDomainPaths(siteSlug: string | null | undefined, hostname: string | null | undefined) {
  invalidateCustomDomainCache({ hostname, siteSlug })
  const slug = (siteSlug ?? "").trim()
  const siteQuery = slug ? `?site=${encodeURIComponent(slug)}` : ""
  revalidatePath(`/admin/site-settings${siteQuery}`)
  revalidatePath("/admin/site-settings")
  revalidatePath("/platform-admin/domains")
}

export async function addCustomDomainAction(input: {
  siteId: string
  hostname: string
}): Promise<DomainMutationResult> {
  const supabase = await createClient()
  const vercelAdapter = createVercelDomainsAdapter()
  const result = (await addCustomDomainWithDeps(
    {
      authClient: supabase,
      adminClientFactory: () => createAdminClient(),
      vercelAdapter,
      logActivity: (params: Parameters<typeof logActivity>[0]) => logActivity(params),
    },
    input,
  )) as DomainMutationResult

  if (result.ok) {
    revalidateDomainPaths(result.siteSlug, result.domain.hostname)
  }

  return result
}

export async function verifyCustomDomainAction(input: {
  siteId: string
  domainId: string
}): Promise<DomainMutationResult> {
  const supabase = await createClient()
  const vercelAdapter = createVercelDomainsAdapter()
  const result = (await verifyCustomDomainWithDeps(
    {
      authClient: supabase,
      adminClientFactory: () => createAdminClient(),
      vercelAdapter,
      logActivity: (params: Parameters<typeof logActivity>[0]) => logActivity(params),
    },
    input,
  )) as DomainMutationResult

  if (result.ok) {
    revalidateDomainPaths(result.siteSlug, result.domain.hostname)
  }

  return result
}

export async function setPrimaryCustomDomainAction(input: {
  siteId: string
  domainId: string
  isPrimary: boolean
}): Promise<DomainMutationResult> {
  const supabase = await createClient()
  const result = (await setPrimaryCustomDomainWithDeps(
    {
      authClient: supabase,
      adminClientFactory: () => createAdminClient(),
      logActivity: (params: Parameters<typeof logActivity>[0]) => logActivity(params),
    },
    input,
  )) as DomainMutationResult

  if (result.ok) {
    revalidateDomainPaths(result.siteSlug, result.domain.hostname)
  }

  return result
}

export async function removeCustomDomainAction(input: {
  siteId: string
  domainId: string
}): Promise<RemoveDomainResult> {
  const supabase = await createClient()
  const vercelAdapter = createVercelDomainsAdapter()
  const result = (await removeCustomDomainWithDeps(
    {
      authClient: supabase,
      adminClientFactory: () => createAdminClient(),
      vercelAdapter,
      logActivity: (params: Parameters<typeof logActivity>[0]) => logActivity(params),
    },
    input,
  )) as RemoveDomainResult

  if (result.ok) {
    revalidateDomainPaths(result.siteSlug, result.removedHostname)
  }

  return result
}
