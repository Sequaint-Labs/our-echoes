/**
 * Resolve the user-facing display name for a memorial site.
 *
 * Falls back through a deterministic chain so that user-visible labels in the
 * admin shell never render empty strings, even for legacy sites where the
 * Memorial Basics editor has not yet populated `site_settings.memorial_name`.
 *
 * Order of preference:
 *  1. `knownAs` from `site_settings.memorial_known_as` — the day-to-day name
 *     ("Alex"). Optional; takes precedence in short / familiar contexts (the
 *     `memorialFamiliarName` helper). For the canonical heading-style display
 *     name, `memorialName` still wins (e.g. "Alex Ander Rutherford").
 *  2. `memorialName` from `site_settings` (canonical user-facing full name).
 *  3. `fallbackSiteName` (the internal `public.sites.name` label set once at
 *     creation, e.g. "Remembering Alex"). Retained as a last-line fallback so
 *     un-seeded sites still produce a readable label.
 *  4. `slug` (URL-safe internal id) when nothing else is available.
 *  5. The literal "Memorial" so we never render an empty string.
 *
 * Pure: no DB calls.
 */
export type MemorialDisplayInput = {
  knownAs?: string | null
  memorialName?: string | null
  fallbackSiteName?: string | null
  slug?: string | null
}

function trimmed(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null
  const t = value.trim()
  return t.length > 0 ? t : null
}

export function memorialDisplayName(input: MemorialDisplayInput): string {
  return (
    trimmed(input.memorialName)
    ?? trimmed(input.knownAs)
    ?? trimmed(input.fallbackSiteName)
    ?? trimmed(input.slug)
    ?? "Memorial"
  )
}

/**
 * Short, familiar label for headers/brand links: "About <X>", `<Brand>`.
 * Prefers `knownAs`, then the first whitespace-delimited token of
 * `memorialName`, then falls through `memorialDisplayName` for safety.
 */
export function memorialFamiliarName(input: MemorialDisplayInput): string {
  const known = trimmed(input.knownAs)
  if (known) return known

  const fullName = trimmed(input.memorialName)
  if (fullName) {
    const firstToken = fullName.split(/\s+/)[0]
    if (firstToken) return firstToken
  }

  return memorialDisplayName(input)
}
