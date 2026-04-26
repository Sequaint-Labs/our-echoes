import "server-only"

import { normalizeOriginVisibility, normalizeSupportPromptMode } from "./visibility.mjs"
import { createAdminClient } from "@/lib/supabase/admin"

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

export const ORIGIN_STORY_DEFAULTS: OriginStoryContent = {
  homeVisibility: "light",
  createVisibility: "light",
  donationVisibility: "light",
  supportPromptMode: "footer_and_page",
  homeTitle: "Why OurEchoes.org exists",
  homeExcerpt:
    "OurEchoes.org was created by Bryan Nelson after his father passed on 24 March 2026, so families can keep memories alive in a free, simple, and respectful way.",
  storyTitle: "Our Story",
  storyBody:
    "OurEchoes.org was created by Bryan Nelson after his father passed on 24 March 2026. Bryan created peter.tudhopenelson.com in his memory and then expanded that journey into OurEchoes.org. The mission is to offer a free and simple way for anyone to celebrate memories of departed loved ones, in Peter's memory.",
  lightReference:
    "Our mission is to keep memorials free, simple, and respectful for every family.",
}

const ORIGIN_SETTING_KEYS = {
  homeVisibility: "origin_story_home_visibility",
  createVisibility: "origin_story_create_visibility",
  donationVisibility: "origin_story_donation_visibility",
  supportPromptMode: "support_prompt_mode",
  homeTitle: "origin_story_home_title",
  homeExcerpt: "origin_story_home_excerpt",
  storyTitle: "origin_story_page_title",
  storyBody: "origin_story_page_body",
  lightReference: "origin_story_light_reference",
} as const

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

function getAdminClientOrNull() {
  try {
    return createAdminClient()
  } catch {
    return null
  }
}

function sanitizeText(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : fallback
}

export async function getOriginStoryContent(siteId: string | null): Promise<OriginStoryContent> {
  const admin = getAdminClientOrNull()
  if (!admin || !siteId) return ORIGIN_STORY_DEFAULTS

  const keys = Object.values(ORIGIN_SETTING_KEYS)
  const { data, error } = await admin
    .from("site_settings")
    .select("key, value")
    .eq("site_id", siteId)
    .in("key", keys)

  if (error) {
    if (isSchemaMissingError(error)) {
      return ORIGIN_STORY_DEFAULTS
    }
    throw error
  }

  const map = new Map<string, string>()
  for (const row of data ?? []) {
    map.set(String(row.key), String(row.value ?? ""))
  }

  return {
    homeVisibility: normalizeOriginVisibility(
      map.get(ORIGIN_SETTING_KEYS.homeVisibility) ?? ORIGIN_STORY_DEFAULTS.homeVisibility,
    ) as OriginVisibility,
    createVisibility: normalizeOriginVisibility(
      map.get(ORIGIN_SETTING_KEYS.createVisibility) ?? ORIGIN_STORY_DEFAULTS.createVisibility,
    ) as OriginVisibility,
    donationVisibility: normalizeOriginVisibility(
      map.get(ORIGIN_SETTING_KEYS.donationVisibility) ?? ORIGIN_STORY_DEFAULTS.donationVisibility,
    ) as OriginVisibility,
    supportPromptMode: normalizeSupportPromptMode(
      map.get(ORIGIN_SETTING_KEYS.supportPromptMode) ?? ORIGIN_STORY_DEFAULTS.supportPromptMode,
    ),
    homeTitle: sanitizeText(map.get(ORIGIN_SETTING_KEYS.homeTitle), ORIGIN_STORY_DEFAULTS.homeTitle),
    homeExcerpt: sanitizeText(map.get(ORIGIN_SETTING_KEYS.homeExcerpt), ORIGIN_STORY_DEFAULTS.homeExcerpt),
    storyTitle: sanitizeText(map.get(ORIGIN_SETTING_KEYS.storyTitle), ORIGIN_STORY_DEFAULTS.storyTitle),
    storyBody: sanitizeText(map.get(ORIGIN_SETTING_KEYS.storyBody), ORIGIN_STORY_DEFAULTS.storyBody),
    lightReference: sanitizeText(
      map.get(ORIGIN_SETTING_KEYS.lightReference),
      ORIGIN_STORY_DEFAULTS.lightReference,
    ),
  }
}

export function toOriginStorySettingRows(siteId: string, content: OriginStoryContent) {
  return [
    {
      site_id: siteId,
      key: ORIGIN_SETTING_KEYS.homeVisibility,
      value: content.homeVisibility,
      description: "Origin-story visibility for memorial homepage module (off/light/full)",
    },
    {
      site_id: siteId,
      key: ORIGIN_SETTING_KEYS.createVisibility,
      value: content.createVisibility,
      description: "Origin-story visibility for create/onboarding flow (off/light/full)",
    },
    {
      site_id: siteId,
      key: ORIGIN_SETTING_KEYS.donationVisibility,
      value: content.donationVisibility,
      description: "Origin-story visibility for donation surfaces (off/light/full)",
    },
    {
      site_id: siteId,
      key: ORIGIN_SETTING_KEYS.supportPromptMode,
      value: content.supportPromptMode,
      description: "Support prompt placement mode (off/footer_only/footer_and_page)",
    },
    {
      site_id: siteId,
      key: ORIGIN_SETTING_KEYS.homeTitle,
      value: content.homeTitle,
      description: "Origin-story heading shown on homepage module",
    },
    {
      site_id: siteId,
      key: ORIGIN_SETTING_KEYS.homeExcerpt,
      value: content.homeExcerpt,
      description: "Origin-story excerpt shown on homepage module",
    },
    {
      site_id: siteId,
      key: ORIGIN_SETTING_KEYS.storyTitle,
      value: content.storyTitle,
      description: "Title shown on the Our Story page",
    },
    {
      site_id: siteId,
      key: ORIGIN_SETTING_KEYS.storyBody,
      value: content.storyBody,
      description: "Long-form narrative shown on the Our Story page",
    },
    {
      site_id: siteId,
      key: ORIGIN_SETTING_KEYS.lightReference,
      value: content.lightReference,
      description: "Short origin-story reference used in onboarding/donation copy",
    },
  ]
}
