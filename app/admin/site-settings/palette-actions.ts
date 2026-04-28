"use server"

import { revalidatePath } from "next/cache"
import { logActivity } from "@/lib/activity-log"
import { hasMemorialManagementRole, hasPlatformManagementRole } from "@/lib/authz/memberships"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import {
  mergeTheme,
  validateThemeShape,
} from "@/lib/site-theme/palette-core.mjs"

const TOKEN_NAMES = [
  "primary",
  "background",
  "card",
  "muted",
  "border",
  "foreground",
  "accent",
] as const

type Theme = {
  preset: string
  tokens: {
    primary: string
    background: string
    card: string
    muted: string
    border: string
    foreground: string
    accent: string
  }
}

export type UpdateThemeInput = {
  siteId: string
  siteSlug?: string | null
  presetId: string
  tokens: Record<string, string>
}

export type ThemeActionResult =
  | { ok: true; theme: Theme | null }
  | { ok: false; error: string }

async function authorize(siteId: string): Promise<{ ok: true; userId: string } | { ok: false; error: string }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: "You must be signed in." }
  const [canPlatform, canMemorial] = await Promise.all([
    hasPlatformManagementRole(supabase, user.id),
    hasMemorialManagementRole(supabase, user.id, siteId),
  ])
  if (!canPlatform && !canMemorial) {
    return { ok: false, error: "You do not have permission to change the palette." }
  }
  return { ok: true, userId: user.id }
}

function revalidateForSite(slug: string | null | undefined): void {
  const trimmed = (slug ?? "").trim()
  const siteQuery = trimmed ? `?site=${encodeURIComponent(trimmed)}` : ""
  revalidatePath(`/admin/site-settings${siteQuery}`)
  revalidatePath(`/admin${siteQuery}`)
  revalidatePath("/")
  revalidatePath("/about")
  revalidatePath("/gallery")
  revalidatePath("/messages")
  revalidatePath("/timeline")
}

export async function updateSiteThemeAction(input: UpdateThemeInput): Promise<ThemeActionResult> {
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  if (!siteId) return { ok: false, error: "Missing siteId." }
  const auth = await authorize(siteId)
  if (!auth.ok) return auth

  const presetId = typeof input.presetId === "string" && input.presetId.length > 0
    ? input.presetId
    : "warm-classic"
  const tokens: Record<string, string> = {}
  if (input.tokens && typeof input.tokens === "object") {
    const incoming = input.tokens as Record<string, unknown>
    for (const key of TOKEN_NAMES) {
      const v = incoming[key]
      if (typeof v === "string") tokens[key] = v
    }
  }
  const merged = mergeTheme(presetId, tokens) as Theme
  const validated = validateThemeShape(merged) as { ok: true; theme: Theme | null } | { ok: false; error: string }
  if (!validated.ok) {
    return { ok: false, error: validated.error }
  }

  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
  } catch {
    return { ok: false, error: "Server is missing Supabase service role credentials." }
  }

  const { error: updateErr } = await admin
    .from("sites")
    .update({ theme: validated.theme, updated_at: new Date().toISOString() })
    .eq("id", siteId)
  if (updateErr) {
    return { ok: false, error: `Failed to save palette: ${updateErr.message}` }
  }

  await logActivity({
    userId: auth.userId,
    action: "site_theme_updated",
    targetType: "site",
    targetId: siteId,
    siteId,
    details: {
      preset: validated.theme?.preset ?? null,
      slug: input.siteSlug ?? null,
    },
  })

  admin.from("site_activity_log").insert({
    site_id: siteId,
    actor_id: auth.userId,
    action_type: "settings_updated",
    metadata: { change: "theme_updated", preset: validated.theme?.preset ?? null },
  }).then(() => {}, () => {})

  revalidateForSite(input.siteSlug)
  return { ok: true, theme: validated.theme }
}

export async function resetSiteThemeAction(input: { siteId: string; siteSlug?: string | null }): Promise<ThemeActionResult> {
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  if (!siteId) return { ok: false, error: "Missing siteId." }
  const auth = await authorize(siteId)
  if (!auth.ok) return auth

  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
  } catch {
    return { ok: false, error: "Server is missing Supabase service role credentials." }
  }

  const { error: updateErr } = await admin
    .from("sites")
    .update({ theme: null, updated_at: new Date().toISOString() })
    .eq("id", siteId)
  if (updateErr) {
    return { ok: false, error: `Failed to reset palette: ${updateErr.message}` }
  }

  await logActivity({
    userId: auth.userId,
    action: "site_theme_reset",
    targetType: "site",
    targetId: siteId,
    siteId,
    details: { slug: input.siteSlug ?? null },
  })

  admin.from("site_activity_log").insert({
    site_id: siteId,
    actor_id: auth.userId,
    action_type: "settings_updated",
    metadata: { change: "theme_reset" },
  }).then(() => {}, () => {})

  revalidateForSite(input.siteSlug)
  return { ok: true, theme: null }
}
