const SLUG_VALID_RE = /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/

function slugifySegment(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

function clampSlug(candidate) {
  const cleaned = slugifySegment(candidate).slice(0, 63).replace(/-+$/g, "")
  if (cleaned.length < 3) return null
  return SLUG_VALID_RE.test(cleaned) ? cleaned : null
}

/**
 * Generate up to 3 clean, readable memorial subdomain suggestions from the
 * person's name and optional passing date.
 * @param {string} personName
 * @param {string | null | undefined} [deathDate]
 * @returns {string[]}
 */
export function suggestMemorialSlugs(personName, deathDate) {
  const base = slugifySegment(personName)
  if (!base) return []

  const candidates = []
  const primary = clampSlug(base)
  if (primary) candidates.push(primary)

  const remembering = clampSlug(`remembering-${base}`)
  if (remembering) candidates.push(remembering)

  const yearMatch = typeof deathDate === "string" ? /^(\d{4})/.exec(deathDate.trim()) : null
  if (yearMatch) {
    const withYear = clampSlug(`${base}-${yearMatch[1]}`)
    if (withYear) candidates.push(withYear)
  }

  const memorialSuffix = clampSlug(`${base}-memorial`)
  if (memorialSuffix) candidates.push(memorialSuffix)

  const forFamily = clampSlug(`in-memory-of-${base}`)
  if (forFamily) candidates.push(forFamily)

  return Array.from(new Set(candidates)).slice(0, 3)
}
