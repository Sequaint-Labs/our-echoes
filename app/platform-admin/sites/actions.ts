"use server"

import { revalidatePath } from "next/cache"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { logActivity } from "@/lib/activity-log"
import {
  cancelSoftDeleteSiteWithDeps,
  hardPurgeSiteWithDeps,
  reinstateSiteWithDeps,
  softDeleteSiteWithDeps,
  suspendSiteWithDeps,
} from "./site-lifecycle.mjs"

export type SiteLifecycleResult =
  | {
      ok: true
      siteId?: string
      slug?: string
      scheduledPurgeAt?: string | null
      alreadySuspended?: boolean
      alreadyActive?: boolean
      alreadyDeleted?: boolean
      storageObjectsRemoved?: number
    }
  | { ok: false; error: string }

function buildDeps() {
  return {
    adminClientFactory: () => createAdminClient(),
    logActivity: (params: Parameters<typeof logActivity>[0]) => logActivity(params),
  }
}

export async function suspendSite(input: {
  siteId: string
  reason?: string | null
}): Promise<SiteLifecycleResult> {
  const supabase = await createClient()
  const result = (await suspendSiteWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as SiteLifecycleResult
  if (result.ok) {
    revalidatePath("/platform-admin/sites")
    if (result.siteId) revalidatePath(`/platform-admin/sites/${result.siteId}`)
  }
  return result
}

export async function reinstateSite(input: { siteId: string }): Promise<SiteLifecycleResult> {
  const supabase = await createClient()
  const result = (await reinstateSiteWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as SiteLifecycleResult
  if (result.ok) {
    revalidatePath("/platform-admin/sites")
    if (result.siteId) revalidatePath(`/platform-admin/sites/${result.siteId}`)
  }
  return result
}

export async function softDeleteSite(input: {
  siteId: string
  slugConfirmation: string
  gracePeriodMs?: number
}): Promise<SiteLifecycleResult> {
  const supabase = await createClient()
  const result = (await softDeleteSiteWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as SiteLifecycleResult
  if (result.ok) {
    revalidatePath("/platform-admin/sites")
    if (result.siteId) revalidatePath(`/platform-admin/sites/${result.siteId}`)
  }
  return result
}

export async function cancelSiteSoftDelete(input: { siteId: string }): Promise<SiteLifecycleResult> {
  const supabase = await createClient()
  const result = (await cancelSoftDeleteSiteWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as SiteLifecycleResult
  if (result.ok) {
    revalidatePath("/platform-admin/sites")
    if (result.siteId) revalidatePath(`/platform-admin/sites/${result.siteId}`)
  }
  return result
}

export async function hardPurgeSite(input: {
  siteId: string
  slugConfirmation: string
}): Promise<SiteLifecycleResult> {
  const supabase = await createClient()
  const result = (await hardPurgeSiteWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as SiteLifecycleResult
  if (result.ok) {
    revalidatePath("/platform-admin/sites")
  }
  return result
}
