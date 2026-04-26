"use server"

import { revalidatePath } from "next/cache"
import { saveOriginStorySettingsWithDeps } from "@/lib/platform-settings/origin-story-core.mjs"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { logActivity } from "@/lib/activity-log"
import type { OriginStorySettingsState } from "./actions-state"

function clean(value: FormDataEntryValue | null): string {
  return String(value ?? "").trim()
}

export async function saveOriginStorySettingsAction(
  _prev: OriginStorySettingsState,
  formData: FormData,
): Promise<OriginStorySettingsState> {
  const authClient = await createClient()
  const result = await saveOriginStorySettingsWithDeps(
    {
      authClient,
      adminClientFactory: createAdminClient,
      logActivity,
    },
    {
      homeVisibility: clean(formData.get("homeVisibility")),
      createVisibility: clean(formData.get("createVisibility")),
      donationVisibility: clean(formData.get("donationVisibility")),
      supportPromptMode: clean(formData.get("supportPromptMode")),
      homeTitle: clean(formData.get("homeTitle")),
      homeExcerpt: clean(formData.get("homeExcerpt")),
      storyTitle: clean(formData.get("storyTitle")),
      storyBody: clean(formData.get("storyBody")),
      lightReference: clean(formData.get("lightReference")),
    },
  )

  if (!result.ok) {
    return { status: "error", message: result.error }
  }

  revalidatePath("/")
  revalidatePath("/our-story")
  revalidatePath("/support")
  revalidatePath("/platform-admin/origin-story")

  return { status: "success", message: "Origin-story settings saved." }
}
