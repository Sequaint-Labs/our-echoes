import "server-only"

import { createAdminClient } from "@/lib/supabase/admin"
import {
  ORIGIN_STORY_DEFAULTS,
  getOriginStorySettingsWithDeps,
} from "./origin-story-core.mjs"

export type OriginVisibility = "off" | "light" | "full"

export type OriginStoryContent = {
  homeVisibility: OriginVisibility
  createVisibility: OriginVisibility
  donationVisibility: OriginVisibility
  supportPromptMode: "off" | "footer_only" | "footer_and_page"
  homeTitle: string
  homeExcerpt: string
  storyTitle: string
  storyBody: string
  lightReference: string
}

export const PLATFORM_ORIGIN_STORY_DEFAULTS: OriginStoryContent =
  ORIGIN_STORY_DEFAULTS as OriginStoryContent

export async function getOriginStorySettings(): Promise<OriginStoryContent> {
  const content = await getOriginStorySettingsWithDeps({
    adminClientFactory: createAdminClient,
  })
  return content as OriginStoryContent
}
