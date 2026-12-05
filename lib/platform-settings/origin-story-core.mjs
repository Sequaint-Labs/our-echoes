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
  homeTitle: "Why OurEchoes exists",
  homeExcerpt:
    "My dad, Peter Nelson, passed in March 2026. Relatives were spread across countries, and we needed somewhere better than a scrolling WhatsApp chat for the photographs and stories people wanted to send.",
  storyTitle: "Our Story",
  storyBody:
    "My dad, Peter Nelson, passed in March 2026. Relatives were spread across countries, and we needed somewhere better than a scrolling WhatsApp chat for the photographs and stories people wanted to send.\n\nEvery memorial site we looked at felt wrong. Some placed flower ads beside someone's name; others locked a family's photos behind an annual renewal bill after the first year. So I built peter.tudhopenelson.com before his Celebration of Life — a calm page anyone could open in a phone browser without downloading an app.\n\nAfter the service, people kept asking how they could make something similar for their own parents or grandparents. OurEchoes.org opens that same tool free for any family who needs it, supported by voluntary donations rather than ads or subscriptions.\n\nBecause we host OurEchoes free for families and sustain it through voluntary donations, the software behind it is open source under the GNU AGPL v3.0 license. Anyone can read the code on GitHub, verify how family photographs and notes are looked after, download a full-resolution ZIP backup at any time, or run their own copy if they ever wish to.",
  lightReference:
    "OurEchoes.org is open source and free for families — funded by voluntary donations, with no flower ads and no annual renewals.",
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
