"use server"

import { revalidatePath } from "next/cache"
import { logActivity } from "@/lib/activity-log"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { setPublishStateWithDeps } from "./publish-state-core.mjs"

export type PublishStateInput = {
  siteId: string
  siteSlug?: string
  desiredState: "published" | "unpublished"
}

export type PublishStateResult =
  | {
      ok: true
      previousState: "published" | "unpublished"
      newState: "published" | "unpublished"
      changed: boolean
    }
  | { ok: false; error: string; code?: string }

export async function setMemorialPublishState(
  input: PublishStateInput,
): Promise<PublishStateResult> {
  const supabase = await createClient()
  const result = (await setPublishStateWithDeps(
    {
      authClient: supabase,
      adminClientFactory: () => createAdminClient(),
      logActivity: (params: Parameters<typeof logActivity>[0]) => logActivity(params),
    },
    input,
  )) as PublishStateResult & { siteId?: string; slug?: string }

  if (result.ok) {
    const slug = input.siteSlug?.trim() || ""
    const siteQuery = slug ? `?site=${encodeURIComponent(slug)}` : ""
    revalidatePath(`/admin${siteQuery}`)
    revalidatePath(`/admin/site-setup${siteQuery}`)
    revalidatePath("/")
  }

  return result
}
