"use server"

import { revalidatePath } from "next/cache"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { getClientIpFromHeaders } from "@/lib/security/client-ip"
import { checkRateLimit } from "@/lib/security/rate-limit.mjs"
import { verifyTurnstileToken } from "@/lib/security/turnstile"
import { DEFAULT_TIMELINE_TYPES } from "@/lib/timeline-event-types/site-scoped-fetch.mjs"
import type { CreateSiteState } from "./create-site-state"

const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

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

export type SlugAvailability =
  | { status: "available" }
  | { status: "taken" }
  | { status: "invalid"; message: string }

export async function checkSlugAvailability(rawSlug: string): Promise<SlugAvailability> {
  const slug = normalizeSlug(rawSlug)
  if (!slug) return { status: "invalid", message: "Enter a subdomain." }
  if (!SLUG_PATTERN.test(slug)) {
    return {
      status: "invalid",
      message: "Use lowercase letters, numbers, and hyphens (3-63 chars).",
    }
  }
  try {
    const admin = createAdminClient()
    const { data, error } = await admin
      .from("sites")
      .select("id")
      .eq("slug", slug)
      .maybeSingle()
    if (error && !isMissingRelationError(error)) {
      return { status: "invalid", message: "Could not check availability. Try again." }
    }
    return data ? { status: "taken" } : { status: "available" }
  } catch {
    return { status: "invalid", message: "Could not check availability. Try again." }
  }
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

  const clientIp = await getClientIpFromHeaders()
  const CREATE_WINDOW_MS = 60 * 60 * 1000
  const userRate = checkRateLimit(`create_site:user:${user.id}`, {
    limit: 5,
    windowMs: CREATE_WINDOW_MS,
  })
  const ipRate = clientIp
    ? checkRateLimit(`create_site:ip:${clientIp}`, {
        limit: 10,
        windowMs: CREATE_WINDOW_MS,
      })
    : { ok: true }

  if (!userRate.ok || !ipRate.ok) {
    return {
      status: "error",
      message: "Too many memorial creation requests. Please wait a little while before trying again.",
      siteSlug: null,
      adminPath: null,
    }
  }

  const turnstileToken = cleanText(formData.get("turnstileToken")) || null
  const turnstileRes = await verifyTurnstileToken({
    token: turnstileToken,
    remoteIp: clientIp,
  })
  if (!turnstileRes.ok) {
    return {
      status: "error",
      message: turnstileRes.error,
      siteSlug: null,
      adminPath: null,
    }
  }

  const personNameInput = cleanText(formData.get("personName"))
  const knownAsInput = cleanText(formData.get("knownAs"))
  const slugInput = normalizeSlug(cleanText(formData.get("siteSlug")))
  const pronounsInput = cleanText(formData.get("pronouns"))
  const birthDateInput = normalizeDate(cleanText(formData.get("birthDate")))
  const deathDateInput = normalizeDate(cleanText(formData.get("deathDate")))
  const aboutInput = cleanText(formData.get("about"))
  const familiarName = knownAsInput || personNameInput
  const pronounsSummary = pronounsInput ? `Pronouns: ${pronounsInput}.` : ""
  const defaultAboutSummary = [
    `A place to share memories and celebrate the life of ${familiarName}.`,
    pronounsSummary,
  ]
    .filter(Boolean)
    .join(" ")

  if (!personNameInput) {
    return {
      status: "error",
      message: "The remembered person's full name is required.",
      siteSlug: null,
      adminPath: null,
    }
  }

  // Internal label only — visible to platform-admin/audit; user-facing pages
  // read `site_settings.memorial_name` (and now `memorial_known_as`) instead.
  const siteNameInput = `Remembering ${personNameInput}`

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
        // New memorials start as drafts (unpublished) so admins can prepare
        // content before sharing. They can publish from /admin/site-setup.
        published_at: null,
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
      role: "memorial_admin",
      granted_by: user.id,
    })

    if (membershipError) throw membershipError

    const siteSettingsRows = [
      { site_id: siteId, key: "memory_flip_min_seconds", value: "3", description: "Minimum seconds between memory card flips" },
      { site_id: siteId, key: "memory_flip_max_seconds", value: "6", description: "Maximum seconds between memory card flips" },
      { site_id: siteId, key: "memorial_name", value: personNameInput, description: "Primary remembered person name for this memorial site" },
      { site_id: siteId, key: "memorial_known_as", value: knownAsInput || "", description: "What the remembered person was called day-to-day; preferred for personalised UI." },
      { site_id: siteId, key: "memorial_pronouns", value: pronounsInput || "", description: "Optional pronouns for the remembered person" },
      { site_id: siteId, key: "hero_image_url", value: "", description: "Hero/profile image URL for the memorial homepage" },
      { site_id: siteId, key: "memorial_birth_date", value: birthDateInput || "", description: "Birth date text shown for the remembered person" },
      { site_id: siteId, key: "memorial_death_date", value: deathDateInput || "", description: "Death date text shown for the remembered person" },
      { site_id: siteId, key: "about_summary", value: aboutInput || defaultAboutSummary, description: "About section summary copy for this memorial site" },
    ]
    const { error: settingsError } = await admin
      .from("site_settings")
      .upsert(siteSettingsRows, { onConflict: "site_id,key" })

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
    const todayIso = today.toISOString().slice(0, 10)

    const timelineRows: Array<{
      site_id: string
      title: string
      description: string
      event_date: string
      display_order: number
      event_type: string
    }> = []

    let displayOrder = 1
    if (birthDateInput) {
      timelineRows.push({
        site_id: siteId,
        title: `${personNameInput} was born`,
        description: "A new life and story began.",
        event_date: birthDateInput,
        display_order: displayOrder++,
        event_type: "birth",
      })
    }
    timelineRows.push({
      site_id: siteId,
      title: "Life moments and memories",
      description: "Add milestones, travels, and memorable family moments here.",
      event_date: birthDateInput || todayIso,
      display_order: displayOrder++,
      event_type: "milestone",
    })
    if (deathDateInput) {
      timelineRows.push({
        site_id: siteId,
        title: `${personNameInput} passed away`,
        description: "A final chapter that lives on through shared memories.",
        event_date: deathDateInput,
        display_order: displayOrder++,
        event_type: "death",
      })
    }

    const { error: timelineError } = await admin
      .from("timeline_events")
      .insert(timelineRows)

    if (timelineError) throw timelineError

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
