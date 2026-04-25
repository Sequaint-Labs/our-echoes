"use server"

import { revalidatePath } from "next/cache"
import { ORIGIN_STORY_DEFAULTS, toOriginStorySettingRows } from "@/lib/origin-story/content"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"

const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

const DEFAULT_TIMELINE_TYPES = [
  { value: "birth", label: "Birth", bg_color: "bg-sky-100", text_color: "text-sky-900", border_color: "border-sky-200/80", display_order: 1 },
  { value: "death", label: "Death", bg_color: "bg-stone-200", text_color: "text-stone-800", border_color: "border-stone-300/80", display_order: 2 },
  { value: "milestone", label: "Milestone", bg_color: "bg-amber-100", text_color: "text-amber-950", border_color: "border-amber-200/80", display_order: 3 },
]

export type CreateSiteState = {
  status: "idle" | "error" | "success"
  message: string | null
  siteSlug: string | null
  adminPath: string | null
}

export const INITIAL_CREATE_SITE_STATE: CreateSiteState = {
  status: "idle",
  message: null,
  siteSlug: null,
  adminPath: null,
}

function cleanText(value: FormDataEntryValue | null): string {
  return String(value ?? "").trim()
}

function normalizeSlug(raw: string): string {
  return raw.trim().toLowerCase()
}

function normalizeDate(raw: string): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  return trimmed
}

function isMissingRelationError(error: unknown): boolean {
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

export async function createMemorialSiteAction(
  _previousState: CreateSiteState,
  formData: FormData,
): Promise<CreateSiteState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return {
      status: "error",
      message: "Please sign in to create a memorial site.",
      siteSlug: null,
      adminPath: null,
    }
  }

  const siteNameInput = cleanText(formData.get("siteName"))
  const personNameInput = cleanText(formData.get("personName"))
  const slugInput = normalizeSlug(cleanText(formData.get("siteSlug")))
  const relationInput = cleanText(formData.get("relation"))
  const pronounsInput = cleanText(formData.get("pronouns"))
  const birthDateInput = normalizeDate(cleanText(formData.get("birthDate")))
  const deathDateInput = normalizeDate(cleanText(formData.get("deathDate")))
  const aboutInput = cleanText(formData.get("about"))
  const relationSummary = relationInput ? `${relationInput} of the person remembered.` : ""
  const pronounsSummary = pronounsInput ? `Pronouns: ${pronounsInput}.` : ""
  const defaultAboutSummary = [
    `A place to share memories and celebrate the life of ${personNameInput}.`,
    relationSummary,
    pronounsSummary,
  ]
    .filter(Boolean)
    .join(" ")

  if (!siteNameInput || !personNameInput) {
    return {
      status: "error",
      message: "Memorial site name and remembered person name are required.",
      siteSlug: null,
      adminPath: null,
    }
  }

  if (!SLUG_PATTERN.test(slugInput)) {
    return {
      status: "error",
      message:
        "Site slug must use lowercase letters, numbers, and hyphens (3-63 chars).",
      siteSlug: null,
      adminPath: null,
    }
  }

  try {
    const admin = createAdminClient()

    const { data: existingSite } = await admin
      .from("sites")
      .select("id")
      .eq("slug", slugInput)
      .maybeSingle()

    if (existingSite) {
      return {
        status: "error",
        message: "That memorial subdomain is already taken. Please choose another slug.",
        siteSlug: null,
        adminPath: null,
      }
    }

    const { data: insertedSite, error: siteInsertError } = await admin
      .from("sites")
      .insert({
        slug: slugInput,
        name: siteNameInput,
        created_by: user.id,
      })
      .select("id, slug")
      .single()

    if (siteInsertError || !insertedSite) {
      if (isMissingRelationError(siteInsertError)) {
        return {
          status: "error",
          message:
            "Phase 3 database migration is not applied yet. Run tenancy migrations before creating new memorial sites.",
          siteSlug: null,
          adminPath: null,
        }
      }

      throw siteInsertError
    }

    const siteId = insertedSite.id

    const { error: membershipError } = await admin.from("site_memberships").insert({
      site_id: siteId,
      user_id: user.id,
      role: "memorial_owner",
      granted_by: user.id,
    })

    if (membershipError) throw membershipError

    const siteSettingsRows = [
      { site_id: siteId, key: "memory_flip_min_seconds", value: "3", description: "Minimum seconds between memory card flips" },
      { site_id: siteId, key: "memory_flip_max_seconds", value: "6", description: "Maximum seconds between memory card flips" },
      { site_id: siteId, key: "memorial_name", value: personNameInput, description: "Primary remembered person name for this memorial site" },
      { site_id: siteId, key: "memorial_relation", value: relationInput || "", description: "Optional relationship context for the remembered person" },
      { site_id: siteId, key: "memorial_pronouns", value: pronounsInput || "", description: "Optional pronouns for the remembered person" },
      { site_id: siteId, key: "hero_image_url", value: "/peter-nelson-hero.png", description: "Hero/profile image URL for the memorial homepage" },
      { site_id: siteId, key: "memorial_birth_date", value: birthDateInput || "", description: "Birth date text shown for the remembered person" },
      { site_id: siteId, key: "memorial_death_date", value: deathDateInput || "", description: "Death date text shown for the remembered person" },
      { site_id: siteId, key: "about_summary", value: aboutInput || defaultAboutSummary, description: "About section summary copy for this memorial site" },
    ]
    const originSettingsRows = toOriginStorySettingRows(siteId, ORIGIN_STORY_DEFAULTS)

    const { error: settingsError } = await admin
      .from("site_settings")
      .upsert([...siteSettingsRows, ...originSettingsRows], { onConflict: "site_id,key" })

    if (settingsError) throw settingsError

    const { data: defaultTheme } = await admin
      .from("theme_catalog")
      .select("id")
      .eq("key", "legacy-classic")
      .maybeSingle()

    if (defaultTheme?.id) {
      await admin.from("site_theme_assignments").upsert(
        {
          site_id: siteId,
          theme_id: defaultTheme.id,
          pinned: true,
          assigned_by: user.id,
        },
        { onConflict: "site_id" },
      )
    }

    const { data: defaultLayoutVersion } = await admin
      .from("layout_version_catalog")
      .select("id")
      .eq("key", "legacy-v1")
      .maybeSingle()

    if (defaultLayoutVersion?.id) {
      await admin.from("site_layout_version_assignments").upsert(
        {
          site_id: siteId,
          current_version_id: defaultLayoutVersion.id,
          previous_version_id: null,
          pinned: true,
          migrated_by: user.id,
          migrated_at: new Date().toISOString(),
        },
        { onConflict: "site_id" },
      )
    }

    const { error: eventTypesError } = await admin.from("timeline_event_types").upsert(
      DEFAULT_TIMELINE_TYPES.map((type) => ({
        site_id: siteId,
        ...type,
      })),
      { onConflict: "site_id,value" },
    )
    if (eventTypesError) throw eventTypesError

    const today = new Date()
    const fallbackBirth = `${today.getFullYear() - 70}-01-01`
    const fallbackDeath = `${today.getFullYear()}-01-01`

    const timelineRows = [
      {
        site_id: siteId,
        title: `${personNameInput} was born`,
        description: "A new life and story began.",
        event_date: birthDateInput || fallbackBirth,
        display_order: 1,
        event_type: "birth",
      },
      {
        site_id: siteId,
        title: "Life moments and memories",
        description: "Add milestones, travels, and memorable family moments here.",
        event_date: birthDateInput || fallbackBirth,
        display_order: 2,
        event_type: "milestone",
      },
      {
        site_id: siteId,
        title: `${personNameInput} passed away`,
        description: "A final chapter that lives on through shared memories.",
        event_date: deathDateInput || fallbackDeath,
        display_order: 3,
        event_type: "death",
      },
    ]

    const { error: timelineError } = await admin
      .from("timeline_events")
      .insert(timelineRows)

    if (timelineError) throw timelineError

    const { error: mediaSeedError } = await admin
      .from("media")
      .insert({
        site_id: siteId,
        user_id: user.id,
        title: `${personNameInput} portrait`,
        description: "Sample gallery item. Replace this with your own photo.",
        media_type: "photo",
        file_url: "/peter-nelson-hero.png",
        thumbnail_url: null,
        visibility: "public",
        status: "approved",
      })

    if (mediaSeedError) throw mediaSeedError

    const { error: messageSeedError } = await admin
      .from("messages")
      .insert({
        site_id: siteId,
        user_id: user.id,
        title: `Welcome to ${siteNameInput}`,
        content:
          `This is a starter tribute message for ${personNameInput}. Edit or replace it with your own memories from the admin setup page.`,
        visibility: "public",
        status: "approved",
      })

    if (messageSeedError) throw messageSeedError

    revalidatePath("/admin")
    revalidatePath(`/admin/site-setup?site=${slugInput}`)

    return {
      status: "success",
      message: "Memorial site created and seeded with starter content.",
      siteSlug: slugInput,
      adminPath: `/admin/site-setup?site=${slugInput}`,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create memorial site."
    return {
      status: "error",
      message,
      siteSlug: null,
      adminPath: null,
    }
  }
}
