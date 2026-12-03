import "server-only"

import { createAdminClient } from "@/lib/supabase/admin"

export const MEMORIAL_BASICS_KEYS = [
  "memorial_name",
  "memorial_known_as",
  "memorial_pronouns",
  "memorial_birth_date",
  "memorial_death_date",
  "hero_image_url",
  "about_image_url",
  "about_summary",
  "hero_quote",
  "about_intro",
  "about_body",
  "about_poem_title",
  "about_poem_body",
  "about_poem_attribution",
  "about_family_note",
  "about_service_details",
  "footer_tribute_line",
  "show_botanical_motifs",
] as const

export type MemorialBasicsKey = (typeof MEMORIAL_BASICS_KEYS)[number]

export type MemorialBasics = {
  memorialName: string | null
  memorialKnownAs: string | null
  memorialPronouns: string | null
  memorialBirthDate: string | null
  memorialDeathDate: string | null
  heroImageUrl: string | null
  aboutImageUrl: string | null
  aboutSummary: string | null
  heroQuote: string | null
  aboutIntro: string | null
  aboutBody: string | null
  aboutPoemTitle: string | null
  aboutPoemBody: string | null
  aboutPoemAttribution: string | null
  aboutFamilyNote: string | null
  aboutServiceDetails: string | null
  footerTributeLine: string | null
  showBotanicalMotifs: boolean
}

const DEFAULT_BASICS: MemorialBasics = {
  memorialName: null,
  memorialKnownAs: null,
  memorialPronouns: null,
  memorialBirthDate: null,
  memorialDeathDate: null,
  heroImageUrl: null,
  aboutImageUrl: null,
  aboutSummary: null,
  heroQuote: null,
  aboutIntro: null,
  aboutBody: null,
  aboutPoemTitle: null,
  aboutPoemBody: null,
  aboutPoemAttribution: null,
  aboutFamilyNote: null,
  aboutServiceDetails: null,
  footerTributeLine: null,
  showBotanicalMotifs: true,
}

/**
 * Read the canonical "memorial basics" values from `site_settings` for a site.
 * Falls back to nulls when a key is missing (callers should layer their own
 * fallbacks for legacy/un-seeded sites).
 */
export async function getMemorialBasics(siteId: string | null): Promise<MemorialBasics> {
  if (!siteId) return { ...DEFAULT_BASICS }

  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
  } catch {
    return { ...DEFAULT_BASICS }
  }

  const { data, error } = await admin
    .from("site_settings")
    .select("key, value")
    .eq("site_id", siteId)
    .in("key", [...MEMORIAL_BASICS_KEYS])

  if (error) return { ...DEFAULT_BASICS }

  const map = new Map<string, string>()
  for (const row of data ?? []) {
    if (row?.key && typeof row.value === "string") {
      map.set(String(row.key), row.value)
    }
  }

  const pick = (key: MemorialBasicsKey): string | null => {
    const v = map.get(key)
    if (typeof v !== "string") return null
    const t = v.trim()
    return t.length > 0 ? t : null
  }

  return {
    memorialName: pick("memorial_name"),
    memorialKnownAs: pick("memorial_known_as"),
    memorialPronouns: pick("memorial_pronouns"),
    memorialBirthDate: pick("memorial_birth_date"),
    memorialDeathDate: pick("memorial_death_date"),
    heroImageUrl: pick("hero_image_url"),
    aboutImageUrl: pick("about_image_url"),
    aboutSummary: pick("about_summary"),
    heroQuote: pick("hero_quote"),
    aboutIntro: pick("about_intro"),
    aboutBody: pick("about_body"),
    aboutPoemTitle: pick("about_poem_title"),
    aboutPoemBody: pick("about_poem_body"),
    aboutPoemAttribution: pick("about_poem_attribution"),
    aboutFamilyNote: pick("about_family_note"),
    aboutServiceDetails: pick("about_service_details"),
    footerTributeLine: pick("footer_tribute_line"),
    showBotanicalMotifs: pick("show_botanical_motifs") !== "false",
  }
}

export function formatMemorialDateRange(basics: MemorialBasics): string | null {
  const { memorialBirthDate, memorialDeathDate } = basics
  if (!memorialBirthDate && !memorialDeathDate) return null
  if (memorialBirthDate && memorialDeathDate) return `${memorialBirthDate} - ${memorialDeathDate}`
  return memorialBirthDate ?? memorialDeathDate
}
