// Platform-global origin-story settings.
//
// Origin Story is a single piece of copy edited from
// `/platform-admin/origin-story` and rendered ONLY on the canonical
// (apex/www) homepage. It is NOT per-memorial-site. Storage lives in
// `public.platform_settings` (a global key/value table; see migration
// 20260426220000_platform_settings_origin_story.sql).
//
// This module is pure ESM so node:test can exercise it without next/headers.
// Authorization rules:
// - Only active Platform Owner / Platform Admin (not suspended) can save.
// - Reads are unauthenticated; the rendered surface is public copy.

import { normalizeOriginVisibility, normalizeSupportPromptMode } from "../origin-story/visibility.mjs"

export const ORIGIN_STORY_DEFAULTS = {
  homeVisibility: "light",
  createVisibility: "light",
  donationVisibility: "light",
  supportPromptMode: "footer_and_page",
  homeTitle: "Why I built OurEchoes.org",
  homeExcerpt:
    "After my dad, Peter Nelson, died in March 2026, our family needed a simple website where relatives and friends could share photos and stories without ads, apps, or subscription renewals. I built peter.tudhopenelson.com for him, then opened the same tool for other families as OurEchoes.org.",
  storyTitle: "Our Story",
  storyBody:
    "After my dad, Peter Nelson, died in March 2026, our family wanted one simple place where cousins abroad, old colleagues, and neighbors could gather their photos and memories. Most memorial sites we found were cluttered with banner ads, flower upsells, or yearly paywalls.\n\nI built peter.tudhopenelson.com for him first so everyone had a quiet, reliable site they could open right from a phone browser before his Celebration of Life.\n\nOurEchoes.org makes that same tool available to any family for free, without ads or required renewals.",
  lightReference:
    "OurEchoes.org is free for families and funded by optional donations, with no ads or paid upgrades.",
}

export const PLATFORM_ORIGIN_STORY_KEYS = {
  homeVisibility: "origin_story_home_visibility",
  createVisibility: "origin_story_create_visibility",
  donationVisibility: "origin_story_donation_visibility",
  supportPromptMode: "support_prompt_mode",
  homeTitle: "origin_story_home_title",
  homeExcerpt: "origin_story_home_excerpt",
  storyTitle: "origin_story_page_title",
  storyBody: "origin_story_page_body",
  lightReference: "origin_story_light_reference",
}

const ORDERED_KEYS = [
  "homeVisibility",
  "createVisibility",
  "donationVisibility",
  "supportPromptMode",
  "homeTitle",
  "homeExcerpt",
  "storyTitle",
  "storyBody",
  "lightReference",
]

const ERROR_MESSAGES = {
  not_authenticated: "You must be signed in.",
  forbidden: "Only Platform Owner or Platform Admin can edit origin-story settings.",
  service_unavailable: "Server is missing Supabase service role credentials.",
  supabase_error: "Failed to save origin-story settings.",
}

export function originStoryErrorMessage(code, detail) {
  if (code === "supabase_error" && detail) {
    return `Failed to save origin-story settings: ${detail}`
  }
  return ERROR_MESSAGES[code] ?? "Failed to save origin-story settings."
}

function relationMissing(error) {
  if (!error || typeof error !== "object") return false
  const message = typeof error.message === "string" ? error.message : ""
  const code = typeof error.code === "string" ? error.code : ""
  return code === "PGRST205" || message.includes("schema cache")
}

function sanitizeText(value, fallback) {
  if (typeof value !== "string") return fallback
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : fallback
}

// Convert a stored JSONB value back into a string for our text/enum fields.
// We store strings as JSON strings; older bootstraps may have written
// numeric/boolean noise, so be defensive.
function jsonbToString(raw) {
  if (raw === null || raw === undefined) return ""
  if (typeof raw === "string") return raw
  return String(raw)
}

export function mapPlatformSettingsToContent(rows) {
  const map = new Map()
  for (const row of rows ?? []) {
    map.set(String(row.key), jsonbToString(row.value))
  }
  return {
    homeVisibility: normalizeOriginVisibility(
      map.get(PLATFORM_ORIGIN_STORY_KEYS.homeVisibility) ?? ORIGIN_STORY_DEFAULTS.homeVisibility,
    ),
    createVisibility: normalizeOriginVisibility(
      map.get(PLATFORM_ORIGIN_STORY_KEYS.createVisibility) ?? ORIGIN_STORY_DEFAULTS.createVisibility,
    ),
    donationVisibility: normalizeOriginVisibility(
      map.get(PLATFORM_ORIGIN_STORY_KEYS.donationVisibility) ?? ORIGIN_STORY_DEFAULTS.donationVisibility,
    ),
    supportPromptMode: normalizeSupportPromptMode(
      map.get(PLATFORM_ORIGIN_STORY_KEYS.supportPromptMode) ?? ORIGIN_STORY_DEFAULTS.supportPromptMode,
    ),
    homeTitle: sanitizeText(map.get(PLATFORM_ORIGIN_STORY_KEYS.homeTitle), ORIGIN_STORY_DEFAULTS.homeTitle),
    homeExcerpt: sanitizeText(map.get(PLATFORM_ORIGIN_STORY_KEYS.homeExcerpt), ORIGIN_STORY_DEFAULTS.homeExcerpt),
    storyTitle: sanitizeText(map.get(PLATFORM_ORIGIN_STORY_KEYS.storyTitle), ORIGIN_STORY_DEFAULTS.storyTitle),
    storyBody: sanitizeText(map.get(PLATFORM_ORIGIN_STORY_KEYS.storyBody), ORIGIN_STORY_DEFAULTS.storyBody),
    lightReference: sanitizeText(
      map.get(PLATFORM_ORIGIN_STORY_KEYS.lightReference),
      ORIGIN_STORY_DEFAULTS.lightReference,
    ),
  }
}

const KEY_DESCRIPTIONS = {
  homeVisibility: "Origin-story visibility for canonical homepage module (off/light/full)",
  createVisibility: "Origin-story visibility for create/onboarding flow (off/light/full)",
  donationVisibility: "Origin-story visibility for donation surfaces (off/light/full)",
  supportPromptMode: "Support prompt placement mode (off/footer_only/footer_and_page)",
  homeTitle: "Origin-story heading shown on canonical homepage module",
  homeExcerpt: "Origin-story excerpt shown on canonical homepage module",
  storyTitle: "Title shown on the /our-story page",
  storyBody: "Long-form narrative shown on the /our-story page",
  lightReference: "Short origin-story reference used in onboarding/donation copy",
}

export function toPlatformSettingsRows(content, actorUserId) {
  const updatedAt = new Date().toISOString()
  return ORDERED_KEYS.map((field) => ({
    key: PLATFORM_ORIGIN_STORY_KEYS[field],
    value: content[field],
    description: KEY_DESCRIPTIONS[field],
    updated_at: updatedAt,
    updated_by: actorUserId ?? null,
  }))
}

function normalizeContentInput(input, current) {
  const merged = { ...current }
  for (const field of ORDERED_KEYS) {
    if (input[field] === undefined) continue
    const raw = input[field]
    if (field === "homeVisibility" || field === "createVisibility" || field === "donationVisibility") {
      merged[field] = normalizeOriginVisibility(raw)
      continue
    }
    if (field === "supportPromptMode") {
      merged[field] = normalizeSupportPromptMode(raw)
      continue
    }
    merged[field] = sanitizeText(raw, current[field])
  }
  return merged
}

async function getCallerActivePlatformRoles(supabase, userId) {
  const { data, error } = await supabase
    .from("platform_memberships")
    .select("role, suspended_at")
    .eq("user_id", userId)
  if (error) {
    if (relationMissing(error)) return []
    throw error
  }
  return (data ?? [])
    .filter((row) => !row.suspended_at)
    .map((row) => String(row.role))
}

export async function getOriginStorySettingsWithDeps(deps) {
  const { adminClientFactory } = deps
  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return ORIGIN_STORY_DEFAULTS
  }
  const keys = Object.values(PLATFORM_ORIGIN_STORY_KEYS)
  const { data, error } = await admin
    .from("platform_settings")
    .select("key, value")
    .in("key", keys)
  if (error) {
    if (relationMissing(error)) return ORIGIN_STORY_DEFAULTS
    throw error
  }
  return mapPlatformSettingsToContent(data ?? [])
}

export async function saveOriginStorySettingsWithDeps(deps, input) {
  const { authClient, adminClientFactory, logActivity } = deps

  const {
    data: { user },
  } = await authClient.auth.getUser()
  if (!user) {
    return { ok: false, error: originStoryErrorMessage("not_authenticated") }
  }

  const roles = await getCallerActivePlatformRoles(authClient, user.id)
  const isPlatformManager =
    roles.includes("platform_owner") || roles.includes("platform_admin")
  if (!isPlatformManager) {
    return { ok: false, error: originStoryErrorMessage("forbidden") }
  }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: originStoryErrorMessage("service_unavailable") }
  }

  const current = await getOriginStorySettingsWithDeps({ adminClientFactory: () => admin })
  const merged = normalizeContentInput(input ?? {}, current)
  const rows = toPlatformSettingsRows(merged, user.id)

  const { error } = await admin
    .from("platform_settings")
    .upsert(rows, { onConflict: "key" })
  if (error) {
    return { ok: false, error: originStoryErrorMessage("supabase_error", error.message) }
  }

  if (typeof logActivity === "function") {
    try {
      await logActivity({
        userId: user.id,
        action: "platform_origin_story_updated",
        targetType: "system",
        targetId: null,
        details: {
          actorUserId: user.id,
          homeVisibility: merged.homeVisibility,
          createVisibility: merged.createVisibility,
          donationVisibility: merged.donationVisibility,
          supportPromptMode: merged.supportPromptMode,
        },
      })
    } catch (err) {
      console.error("[platform-settings/origin-story] Failed to log:", err)
    }
  }

  return { ok: true, content: merged }
}
