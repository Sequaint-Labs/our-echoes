// Memorial basics lifecycle (name, pronouns, dates, portraits, about, footer tribute, slug).
// Pure ESM core so node:test can exercise without next/headers.
//
// Authorization: caller must be a Memorial Admin of the target site, or an
// active (not suspended) Platform Owner / Platform Admin.

export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

export const RESERVED_SLUGS = new Set([
  "www",
  "admin",
  "api",
  "app",
  "auth",
  "platform-admin",
  "create",
  "mail",
  "static",
  "assets",
  "localhost",
])

const FIELD_MAP = [
  ["memorialName", "memorial_name"],
  ["memorialKnownAs", "memorial_known_as"],
  ["memorialPronouns", "memorial_pronouns"],
  ["memorialBirthDate", "memorial_birth_date"],
  ["memorialDeathDate", "memorial_death_date"],
  ["heroImageUrl", "hero_image_url"],
  ["aboutImageUrl", "about_image_url"],
  ["aboutSummary", "about_summary"],
  ["heroQuote", "hero_quote"],
  ["aboutIntro", "about_intro"],
  ["aboutBody", "about_body"],
  ["aboutPoemTitle", "about_poem_title"],
  ["aboutPoemBody", "about_poem_body"],
  ["aboutPoemAttribution", "about_poem_attribution"],
  ["aboutFamilyNote", "about_family_note"],
  ["aboutServiceDetails", "about_service_details"],
  ["footerTributeLine", "footer_tribute_line"],
]

const DATE_KEYS = new Set(["memorial_birth_date", "memorial_death_date"])
const IMAGE_URL_KEYS = new Set(["hero_image_url", "about_image_url"])
const MAX_LENGTHS = {
  hero_quote: 2000,
  about_intro: 10000,
  about_body: 10000,
  about_poem_title: 300,
  about_poem_body: 10000,
  about_poem_attribution: 300,
  about_family_note: 5000,
  about_service_details: 10000,
  footer_tribute_line: 500,
}

const ERROR_MESSAGES = {
  not_authenticated: "You must be signed in.",
  forbidden: "You do not have permission to update memorial basics.",
  forbidden_slug: "Only a Memorial Admin or Platform Admin can change the subdomain.",
  invalid_site: "A target site id is required.",
  invalid_field: "One or more fields are invalid.",
  invalid_date: "Dates must be in YYYY-MM-DD format.",
  invalid_url: "Image URL must start with http(s):// or be empty.",
  invalid_length: "One or more fields exceed the maximum length.",
  invalid_slug: "Subdomain must use lowercase letters, numbers, and hyphens (3-63 chars).",
  reserved_slug: "That subdomain is reserved. Please choose another.",
  taken_slug: "That subdomain is already taken. Please choose another.",
  site_not_found: "Target memorial site was not found.",
  service_unavailable: "Server is missing Supabase service role credentials.",
  supabase_error: "Failed to save memorial basics.",
}

export function memorialBasicsErrorMessage(code, detail) {
  if (code === "supabase_error" && detail) {
    return `Failed to save memorial basics: ${detail}`
  }
  return ERROR_MESSAGES[code] ?? "Failed to save memorial basics."
}

function relationMissing(error, name) {
  if (!error || typeof error !== "object") return false
  const message = typeof error.message === "string" ? error.message : ""
  const code = typeof error.code === "string" ? error.code : ""
  return (
    code === "PGRST205"
    || message.includes(name)
    || message.includes("schema cache")
    || message.includes("does not exist")
  )
}

async function getActivePlatformRoles(authClient, userId) {
  const { data, error } = await authClient
    .from("platform_memberships")
    .select("role, suspended_at")
    .eq("user_id", userId)
  if (error) {
    if (relationMissing(error, "platform_memberships") || relationMissing(error, "suspended_at")) {
      return []
    }
    throw error
  }
  return (data ?? [])
    .filter((row) => !row.suspended_at)
    .map((row) => String(row.role))
    .filter((r) => r === "platform_owner" || r === "platform_admin")
}

async function getSiteRoles(authClient, siteId, userId) {
  const { data, error } = await authClient
    .from("site_memberships")
    .select("role")
    .eq("user_id", userId)
    .eq("site_id", siteId)
  if (error) {
    if (relationMissing(error, "site_memberships")) return []
    throw error
  }
  return (data ?? []).map((r) => {
    const role = String(r.role)
    return role === "memorial_owner" ? "memorial_admin" : role
  })
}

function validateInput(input) {
  const candidates = {}
  for (const [inKey, settingKey] of FIELD_MAP) {
    const v = input?.[inKey]
    if (v === undefined || v === null) continue
    if (typeof v !== "string") {
      return { ok: false, error: memorialBasicsErrorMessage("invalid_field") }
    }
    const trimmed = v.trim()
    if (DATE_KEYS.has(settingKey) && trimmed && !/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return { ok: false, error: memorialBasicsErrorMessage("invalid_date") }
    }
    if (
      IMAGE_URL_KEYS.has(settingKey)
      && trimmed
      && !/^https?:\/\//i.test(trimmed)
      && !trimmed.startsWith("/")
    ) {
      return { ok: false, error: memorialBasicsErrorMessage("invalid_url") }
    }
    const maxLength = MAX_LENGTHS[settingKey]
    if (typeof maxLength === "number" && trimmed.length > maxLength) {
      return { ok: false, error: memorialBasicsErrorMessage("invalid_length") }
    }
    candidates[settingKey] = trimmed
  }
  return { ok: true, candidates }
}

export async function saveMemorialBasicsWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  if (!siteId) return { ok: false, error: memorialBasicsErrorMessage("invalid_site") }

  const { data: userData } = await authClient.auth.getUser()
  const user = userData?.user ?? null
  if (!user) return { ok: false, error: memorialBasicsErrorMessage("not_authenticated") }

  const platformRoles = await getActivePlatformRoles(authClient, user.id)
  const isPlatformAdmin = platformRoles.length > 0
  const siteRoles = isPlatformAdmin ? [] : await getSiteRoles(authClient, siteId, user.id)
  const isMemorialAdmin = siteRoles.includes("memorial_admin")
  const allowed = isPlatformAdmin || isMemorialAdmin
  if (!allowed) return { ok: false, error: memorialBasicsErrorMessage("forbidden") }

  const validation = validateInput(input)
  if (!validation.ok) return validation
  const { candidates } = validation

  const slugRequested = typeof input?.slug === "string" ? input.slug.trim().toLowerCase() : ""
  const candidateKeys = Object.keys(candidates)
  if (candidateKeys.length === 0 && !slugRequested) {
    return { ok: true, changedKeys: [] }
  }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: memorialBasicsErrorMessage("service_unavailable") }
  }

  let slugChange = null
  if (slugRequested) {
    if (!(isPlatformAdmin || isMemorialAdmin)) {
      return { ok: false, error: memorialBasicsErrorMessage("forbidden_slug") }
    }
    if (!SLUG_PATTERN.test(slugRequested)) {
      return { ok: false, error: memorialBasicsErrorMessage("invalid_slug") }
    }

    const { data: currentSite, error: siteReadErr } = await admin
      .from("sites")
      .select("id, slug")
      .eq("id", siteId)
      .maybeSingle()
    if (siteReadErr) {
      return { ok: false, error: memorialBasicsErrorMessage("supabase_error", siteReadErr.message) }
    }
    if (!currentSite) {
      return { ok: false, error: memorialBasicsErrorMessage("site_not_found") }
    }
    const oldSlug = String(currentSite.slug ?? "")
    if (oldSlug !== slugRequested) {
      if (RESERVED_SLUGS.has(slugRequested)) {
        return { ok: false, error: memorialBasicsErrorMessage("reserved_slug") }
      }
      const { data: conflict, error: conflictErr } = await admin
        .from("sites")
        .select("id")
        .eq("slug", slugRequested)
        .maybeSingle()
      if (conflictErr) {
        return {
          ok: false,
          error: memorialBasicsErrorMessage("supabase_error", conflictErr.message),
        }
      }
      if (conflict && conflict.id !== siteId) {
        return { ok: false, error: memorialBasicsErrorMessage("taken_slug") }
      }
      slugChange = { oldSlug, newSlug: slugRequested }
    }
  }

  const changedKeys = []
  if (candidateKeys.length > 0) {
    const { data: existingRows, error: readErr } = await admin
      .from("site_settings")
      .select("key, value")
      .eq("site_id", siteId)
      .in("key", candidateKeys)
    if (readErr) {
      return { ok: false, error: memorialBasicsErrorMessage("supabase_error", readErr.message) }
    }

    const existingMap = new Map()
    for (const row of existingRows ?? []) {
      existingMap.set(String(row.key), typeof row.value === "string" ? row.value : "")
    }

    const rowsToUpsert = []
    for (const key of candidateKeys) {
      const value = candidates[key]
      const existing = existingMap.get(key) ?? ""
      if (existing !== value) {
        changedKeys.push(key)
        rowsToUpsert.push({ site_id: siteId, key, value })
      }
    }

    if (rowsToUpsert.length > 0) {
      const { error: upsertErr } = await admin
        .from("site_settings")
        .upsert(rowsToUpsert, { onConflict: "site_id,key" })
      if (upsertErr) {
        return { ok: false, error: memorialBasicsErrorMessage("supabase_error", upsertErr.message) }
      }
    }
  }

  if (slugChange) {
    const { error: slugUpdateErr } = await admin
      .from("sites")
      .update({ slug: slugChange.newSlug })
      .eq("id", siteId)
    if (slugUpdateErr) {
      return {
        ok: false,
        error: memorialBasicsErrorMessage("supabase_error", slugUpdateErr.message),
      }
    }
  }

  if (deps.logActivity && changedKeys.length > 0) {
    try {
      await deps.logActivity({
        userId: user.id,
        action: "memorial_basics_updated",
        targetType: "site",
        targetId: siteId,
        siteId,
        details: {
          changedKeys,
          hero_image_changed: changedKeys.includes("hero_image_url"),
          about_image_changed: changedKeys.includes("about_image_url"),
        },
      })
    } catch (err) {
      console.error("[admin/site-setup/memorial-basics] log failed:", err)
    }

    const actionType = changedKeys.includes("hero_image_url")
      ? "hero_image_updated"
      : changedKeys.includes("about_summary") || changedKeys.includes("about_image_url")
        ? "about_updated"
        : "settings_updated"
    try {
      Promise.resolve(
        admin.from("site_activity_log").insert({
          site_id: siteId,
          actor_id: user.id,
          action_type: actionType,
          metadata: { changedKeys },
        }),
      ).then(() => {}, () => {})
    } catch {
      // Ignore if site_activity_log is unavailable in isolated unit mocks.
    }
  }

  if (deps.logActivity && slugChange) {
    try {
      await deps.logActivity({
        userId: user.id,
        action: "memorial_slug_changed",
        targetType: "site",
        targetId: siteId,
        siteId,
        details: {
          old_slug: slugChange.oldSlug,
          new_slug: slugChange.newSlug,
          site_id: siteId,
        },
      })
    } catch (err) {
      console.error("[admin/site-setup/memorial-basics] slug log failed:", err)
    }
  }

  return {
    ok: true,
    changedKeys,
    slugChanged: slugChange !== null,
    newSlug: slugChange ? slugChange.newSlug : null,
    oldSlug: slugChange ? slugChange.oldSlug : null,
  }
}
