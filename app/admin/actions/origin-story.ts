"use server"

import { revalidatePath } from "next/cache"
import { hasPlatformManagementRole } from "@/lib/authz/memberships"
import {
  getOriginStoryContent,
  toOriginStorySettingRows,
  type OriginStoryContent,
} from "@/lib/origin-story/content"
import { normalizeOriginVisibility, normalizeSupportPromptMode } from "@/lib/origin-story/visibility.mjs"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"

export type OriginStorySettingsState = {
  status: "idle" | "error" | "success"
  message: string | null
}

export const INITIAL_ORIGIN_STORY_SETTINGS_STATE: OriginStorySettingsState = {
  status: "idle",
  message: null,
}

function clean(value: FormDataEntryValue | null): string {
  return String(value ?? "").trim()
}

function isSchemaMissingError(error: unknown): boolean {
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

export async function saveOriginStorySettingsAction(
  _prev: OriginStorySettingsState,
  formData: FormData,
): Promise<OriginStorySettingsState> {
  const siteId = clean(formData.get("siteId"))
  const siteSlug = clean(formData.get("siteSlug"))

  if (!siteId) {
    return {
      status: "error",
      message: "Site context is required.",
    }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return {
      status: "error",
      message: "Please sign in to update origin-story settings.",
    }
  }

  const canManagePlatform = await hasPlatformManagementRole(supabase, user.id)
  if (!canManagePlatform) {
    return {
      status: "error",
      message: "You do not have permission to update origin-story settings.",
    }
  }

  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
  } catch {
    return {
      status: "error",
      message: "Service-role credentials are not configured.",
    }
  }

  const existing = await getOriginStoryContent(siteId)
  const content: OriginStoryContent = {
    homeVisibility: normalizeOriginVisibility(
      clean(formData.get("homeVisibility")) || existing.homeVisibility,
    ) as OriginStoryContent["homeVisibility"],
    createVisibility: normalizeOriginVisibility(
      clean(formData.get("createVisibility")) || existing.createVisibility,
    ) as OriginStoryContent["createVisibility"],
    donationVisibility: normalizeOriginVisibility(
      clean(formData.get("donationVisibility")) || existing.donationVisibility,
    ) as OriginStoryContent["donationVisibility"],
    supportPromptMode: normalizeSupportPromptMode(
      clean(formData.get("supportPromptMode")) || existing.supportPromptMode,
    ),
    homeTitle: clean(formData.get("homeTitle")) || existing.homeTitle,
    homeExcerpt: clean(formData.get("homeExcerpt")) || existing.homeExcerpt,
    storyTitle: clean(formData.get("storyTitle")) || existing.storyTitle,
    storyBody: clean(formData.get("storyBody")) || existing.storyBody,
    lightReference: clean(formData.get("lightReference")) || existing.lightReference,
  }

  try {
    const { error } = await admin
      .from("site_settings")
      .upsert(toOriginStorySettingRows(siteId, content), { onConflict: "site_id,key" })

    if (error) {
      if (isSchemaMissingError(error)) {
        return {
          status: "error",
          message: "Site settings schema is unavailable. Apply Phase 3 migration first.",
        }
      }
      throw error
    }

    const siteQuery = siteSlug ? `?site=${encodeURIComponent(siteSlug)}` : ""
    revalidatePath(`/admin${siteQuery}`)
    revalidatePath(`/admin/site-setup${siteQuery}`)
    revalidatePath(`/our-story${siteQuery}`)
    revalidatePath("/")
    revalidatePath("/create")

    return {
      status: "success",
      message: "Origin-story settings saved.",
    }
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Failed to save origin-story settings.",
    }
  }
}
