// Pure ESM helpers for site-scoped timeline_event_types reads and reseed.
//
// Kept dependency-free (no Supabase imports) so node:test can exercise the
// shape of the queries against mock clients. The real Supabase client and the
// in-app Server Component caller compose this with a created client.

const PRIMARY_SCHEMA_COLUMNS = "slug, label, color"
const FALLBACK_SCHEMA_COLUMNS = "value, label, bg_color, display_order"

function relationOrColumnMissing(error) {
  if (!error || typeof error !== "object") return false
  const message = typeof error.message === "string" ? error.message : ""
  const code = typeof error.code === "string" ? error.code : ""
  return (
    code === "PGRST205"
    || code === "42703"
    || message.includes("does not exist")
    || message.includes("schema cache")
  )
}

/**
 * Fetch event types for a given site, normalized to { value, label, color }.
 * Throws if siteId is empty/null; returns [] when the site has no rows yet.
 */
export async function fetchTimelineEventTypesWithDeps({ supabase, siteId }) {
  if (!supabase) throw new Error("supabase client is required")
  const id = typeof siteId === "string" ? siteId.trim() : ""
  if (!id) throw new Error("siteId is required to fetch timeline event types")

  const primary = await supabase
    .from("timeline_event_types")
    .select(PRIMARY_SCHEMA_COLUMNS)
    .eq("site_id", id)
    .order("sort_order", { ascending: true })

  if (!primary.error && Array.isArray(primary.data) && primary.data.length > 0) {
    return primary.data.map((row) => ({
      value: row.slug,
      label: row.label,
      color: row.color,
    }))
  }

  if (primary.error && !relationOrColumnMissing(primary.error)) {
    // Real error (auth/RLS/etc) — bubble up zero rather than silently leak
    // unscoped fallback. The legacy fallback is reserved for missing columns.
    return []
  }

  const fallback = await supabase
    .from("timeline_event_types")
    .select(FALLBACK_SCHEMA_COLUMNS)
    .eq("site_id", id)
    .order("display_order", { ascending: true })

  if (!fallback.error && Array.isArray(fallback.data) && fallback.data.length > 0) {
    return fallback.data.map((row) => ({
      value: row.value,
      label: row.label,
      color: row.bg_color,
    }))
  }

  return []
}

/**
 * For a list of sites, insert any missing default event types. Idempotent —
 * does not modify existing rows. Returns per-site `{ inserted, skipped }`.
 */
export async function reseedTimelineEventTypesWithDeps({ admin, defaults, sites }) {
  if (!admin) throw new Error("admin client is required")
  if (!Array.isArray(defaults) || defaults.length === 0) {
    throw new Error("defaults must be a non-empty array")
  }
  if (!Array.isArray(sites)) throw new Error("sites must be an array")

  const results = []
  for (const site of sites) {
    const siteId = typeof site?.id === "string" ? site.id : null
    if (!siteId) {
      results.push({ siteId: null, slug: site?.slug ?? null, inserted: 0, skipped: 0, error: "missing site id" })
      continue
    }

    const existing = await admin
      .from("timeline_event_types")
      .select("value")
      .eq("site_id", siteId)

    if (existing.error) {
      results.push({
        siteId,
        slug: site.slug ?? null,
        inserted: 0,
        skipped: 0,
        error: existing.error.message ?? "failed to read existing rows",
      })
      continue
    }

    const existingValues = new Set(
      (existing.data ?? [])
        .map((row) => (typeof row?.value === "string" ? row.value : null))
        .filter((v) => typeof v === "string"),
    )

    const missing = defaults.filter((d) => !existingValues.has(d.value))
    if (missing.length === 0) {
      results.push({ siteId, slug: site.slug ?? null, inserted: 0, skipped: defaults.length })
      continue
    }

    const rows = missing.map((d) => ({ site_id: siteId, ...d }))
    const upsert = await admin
      .from("timeline_event_types")
      .upsert(rows, { onConflict: "site_id,value" })

    if (upsert.error) {
      results.push({
        siteId,
        slug: site.slug ?? null,
        inserted: 0,
        skipped: defaults.length - missing.length,
        error: upsert.error.message ?? "upsert failed",
      })
      continue
    }

    results.push({
      siteId,
      slug: site.slug ?? null,
      inserted: missing.length,
      skipped: defaults.length - missing.length,
    })
  }

  return results
}

export const DEFAULT_TIMELINE_TYPES = [
  { value: "birth", label: "Birth", bg_color: "bg-sky-100", text_color: "text-sky-900", border_color: "border-sky-200/80", display_order: 1 },
  { value: "death", label: "Death", bg_color: "bg-stone-200", text_color: "text-stone-800", border_color: "border-stone-300/80", display_order: 2 },
  { value: "marriage", label: "Marriage", bg_color: "bg-rose-100", text_color: "text-rose-900", border_color: "border-rose-200/80", display_order: 3 },
  { value: "child_birth", label: "Child's birth", bg_color: "bg-violet-100", text_color: "text-violet-900", border_color: "border-violet-200/80", display_order: 4 },
  { value: "grandchild_birth", label: "Grandchild's birth", bg_color: "bg-fuchsia-100", text_color: "text-fuchsia-900", border_color: "border-fuchsia-200/80", display_order: 5 },
  { value: "milestone", label: "Milestone", bg_color: "bg-amber-100", text_color: "text-amber-950", border_color: "border-amber-200/80", display_order: 6 },
  { value: "education", label: "Education", bg_color: "bg-indigo-100", text_color: "text-indigo-900", border_color: "border-indigo-200/80", display_order: 7 },
  { value: "career", label: "Career", bg_color: "bg-slate-200", text_color: "text-slate-900", border_color: "border-slate-300/80", display_order: 8 },
  { value: "retirement", label: "Retirement", bg_color: "bg-emerald-100", text_color: "text-emerald-900", border_color: "border-emerald-200/80", display_order: 9 },
  { value: "travel", label: "Travel & moves", bg_color: "bg-cyan-100", text_color: "text-cyan-900", border_color: "border-cyan-200/80", display_order: 10 },
  { value: "faith", label: "Faith & community", bg_color: "bg-amber-50", text_color: "text-amber-950", border_color: "border-amber-200/70", display_order: 11 },
  { value: "other", label: "Other", bg_color: "bg-muted", text_color: "text-muted-foreground", border_color: "border-border", display_order: 12 },
]
