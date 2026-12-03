"use server"

import { revalidatePath } from "next/cache"
import { logActivity } from "@/lib/activity-log"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { saveMemorialBasicsWithDeps } from "./memorial-basics-lifecycle.mjs"

export type SaveMemorialBasicsInput = {
  siteId: string
  siteSlug?: string
  slug?: string
  memorialName?: string
  memorialKnownAs?: string
  memorialPronouns?: string
  memorialBirthDate?: string
  memorialDeathDate?: string
  heroImageUrl?: string
  aboutImageUrl?: string
  aboutSummary?: string
  heroQuote?: string
  aboutIntro?: string
  aboutBody?: string
  aboutPoemTitle?: string
  aboutPoemBody?: string
  aboutPoemAttribution?: string
  aboutFamilyNote?: string
  aboutServiceDetails?: string
  footerTributeLine?: string
}

export type SaveMemorialBasicsResult =
  | {
      ok: true
      changedKeys: string[]
      slugChanged?: boolean
      newSlug?: string | null
      oldSlug?: string | null
    }
  | { ok: false; error: string }

export async function saveMemorialBasics(
  input: SaveMemorialBasicsInput,
): Promise<SaveMemorialBasicsResult> {
  const supabase = await createClient()
  const result = (await saveMemorialBasicsWithDeps(
    {
      authClient: supabase,
      adminClientFactory: () => createAdminClient(),
      logActivity: (params: Parameters<typeof logActivity>[0]) => logActivity(params),
    },
    input,
  )) as SaveMemorialBasicsResult

  if (result.ok) {
    const effectiveSlug =
      (result.slugChanged && result.newSlug) || input.siteSlug?.trim() || ""
    const siteQuery = effectiveSlug ? `?site=${encodeURIComponent(effectiveSlug)}` : ""
    revalidatePath(`/admin${siteQuery}`)
    revalidatePath(`/admin/site-setup${siteQuery}`)
    revalidatePath("/", "layout")
    revalidatePath("/")
    revalidatePath("/about")
    if (result.slugChanged && result.oldSlug && result.oldSlug !== effectiveSlug) {
      const oldQuery = `?site=${encodeURIComponent(result.oldSlug)}`
      revalidatePath(`/admin${oldQuery}`)
      revalidatePath(`/admin/site-setup${oldQuery}`)
    }
  }

  return result
}
