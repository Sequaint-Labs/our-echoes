// Pure ESM helpers and canonical constants for migrating `peter.tudhopenelson.com`
// from the legacy single-site repository into `Sequaint-Labs/our-echoes`.

export const PETER_SITE_SLUG = "peter"
export const PETER_SITE_NAME = "Remembering Peter Nelson"
export const PETER_PRIMARY_DOMAIN = "peter.tudhopenelson.com"
export const PETER_PUBLIC_BUCKET = "memorial-media"
export const PETER_FAMILY_BUCKET = "memorial-family-media"

export const PETER_LEGACY_BLOB_ABOUT_URL =
  "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Peter-Nelson-Portrait-UGXHR3CMroNC9S96rEZDdEEzu43FNH.png"

export const PETER_LOCALHOST_GALLERY_LINK =
  "http://localhost:3000/gallery?item=4f3f0c4d-8e8c-4a94-97d1-9290648b1cfd"

export const PETER_CANONICAL_GALLERY_LINK =
  "https://peter.tudhopenelson.com/gallery?item=4f3f0c4d-8e8c-4a94-97d1-9290648b1cfd"

export const PETER_ABOUT_POEM_BODY = [
  "Build me a son, O Lord, who will be strong enough to know when he is weak, and brave enough to face himself when he is afraid; one who will be proud and unbending in honest defeat, and humble and gentle in victory.",
  "Build me a son whose wishbone will not be where his backbone should be; a son who will know Thee and that to know himself is the foundation stone of knowledge.",
  "Lead him, I pray, not in the path of ease and comfort, but under the stress and spur of difficulties and challenge. Here let him learn to stand up in the storm; here let him learn compassion for those who fail.",
  "Build me a son whose heart will be clear, whose goal will be high; a son who will master himself before he seeks to master other men; one who will learn to laugh, yet never forget how to weep; one who will reach into the future, yet never forget the past.",
  "And after all these things are his, add, I pray, enough of a sense of humour, so that he may always be serious, yet never take himself too seriously. Give him humility, so that he may always remember the simplicity of true greatness, the open mind of true wisdom, the meekness of true strength.",
].join("\n\n")

export function rewritePeterMessageContent(content) {
  if (typeof content !== "string") return content
  return content
    .replaceAll(PETER_LOCALHOST_GALLERY_LINK, PETER_CANONICAL_GALLERY_LINK)
    .replace(
      /http:\/\/localhost:3000\/gallery\?item=([a-z0-9-]+)/gi,
      "https://peter.tudhopenelson.com/gallery?item=$1",
    )
}

export function extractSourceStoragePath(rawUrl, bucket = "memorial-media") {
  if (typeof rawUrl !== "string") return null
  const trimmed = rawUrl.trim()
  if (!trimmed) return null
  const marker = `/${bucket}/`
  const idx = trimmed.indexOf(marker)
  if (idx !== -1) {
    const tail = trimmed.slice(idx + marker.length).split(/[?#]/)[0] ?? ""
    if (!tail) return null
    try {
      return decodeURIComponent(tail)
    } catch {
      return tail
    }
  }
  if (!/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !trimmed.startsWith("/")) {
    return trimmed.split(/[?#]/)[0] || null
  }
  return null
}

export function buildPeterTargetStoragePath(sourcePath) {
  const clean = String(sourcePath ?? "").trim().replace(/^\/+/, "")
  if (!clean) return ""
  if (clean.startsWith(`${PETER_SITE_SLUG}/`)) {
    return clean
  }
  return `${PETER_SITE_SLUG}/${clean}`
}

export function buildUserIdRemap(sourceUsers = [], targetUsers = []) {
  const targetByEmail = new Map()
  for (const user of targetUsers) {
    const email = typeof user?.email === "string" ? user.email.trim().toLowerCase() : ""
    if (email && user?.id) {
      targetByEmail.set(email, String(user.id))
    }
  }

  const userIdMap = new Map()
  const missingUsers = []
  for (const src of sourceUsers) {
    if (!src?.id) continue
    const sourceId = String(src.id)
    const email = typeof src.email === "string" ? src.email.trim().toLowerCase() : ""
    const existingTargetId = email ? targetByEmail.get(email) : null
    if (existingTargetId) {
      userIdMap.set(sourceId, existingTargetId)
    } else {
      userIdMap.set(sourceId, sourceId)
      missingUsers.push(src)
    }
  }

  return { userIdMap, missingUsers }
}

export function resolveTargetMediaBucket(visibility) {
  return visibility === "family_only" ? PETER_FAMILY_BUCKET : PETER_PUBLIC_BUCKET
}

export function splitFullName(fullName) {
  if (typeof fullName !== "string") return { firstName: null, lastName: null }
  const clean = fullName.trim().replace(/\s+/g, " ")
  if (!clean) return { firstName: null, lastName: null }
  const parts = clean.split(" ")
  if (parts.length === 1) return { firstName: parts[0], lastName: null }
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  }
}

export function buildTargetProfileRow(sourceProfile, mappedUserId) {
  const { firstName, lastName } = splitFullName(sourceProfile?.full_name)
  const fullName =
    typeof sourceProfile?.full_name === "string" && sourceProfile.full_name.trim()
      ? sourceProfile.full_name.trim()
      : null
  return {
    id: mappedUserId,
    email: sourceProfile?.email ?? null,
    full_name: fullName,
    first_name: sourceProfile?.first_name ?? firstName,
    last_name: sourceProfile?.last_name ?? lastName,
    avatar_url: sourceProfile?.avatar_url ?? null,
    // Global platform admin rights live in `platform_memberships` in our-echoes;
    // per-site memorial admin rights live in `site_memberships`. Never elevate
    // migrated site admins into global `profiles.is_admin`.
    is_admin: false,
    is_family: false,
    email_notifications: sourceProfile?.email_notifications ?? true,
    created_at: sourceProfile?.created_at ?? new Date().toISOString(),
    updated_at: sourceProfile?.updated_at ?? new Date().toISOString(),
  }
}

export function buildPeterMembershipRow(sourceProfile, { siteId, mappedUserId }) {
  const isMemorialAdmin =
    sourceProfile?.is_admin === true
    || sourceProfile?.role === "admin"
    || sourceProfile?.role === "memorial_admin"
  return {
    site_id: siteId,
    user_id: mappedUserId,
    role: isMemorialAdmin ? "memorial_admin" : "contributor",
    is_family: Boolean(sourceProfile?.is_family || isMemorialAdmin),
    is_unmoderated: Boolean(sourceProfile?.is_unmoderated || isMemorialAdmin),
  }
}

export function remapRowForTargetSite(
  row,
  { siteId, userIdMap = new Map(), urlMap = new Map() } = {},
) {
  if (!row || typeof row !== "object") return row
  const next = { ...row, site_id: siteId }

  if ("user_id" in next) {
    next.user_id = next.user_id
      ? (userIdMap.get(String(next.user_id)) ?? String(next.user_id))
      : null
  }
  if ("file_url" in next && typeof next.file_url === "string") {
    next.file_url = urlMap.get(next.file_url) ?? next.file_url
  }
  if ("thumbnail_url" in next && typeof next.thumbnail_url === "string") {
    next.thumbnail_url = urlMap.get(next.thumbnail_url) ?? next.thumbnail_url
  }
  if ("image_url" in next && typeof next.image_url === "string") {
    next.image_url = urlMap.get(next.image_url) ?? next.image_url
  }
  if ("content" in next && typeof next.content === "string") {
    next.content = rewritePeterMessageContent(next.content)
  }

  return next
}

export function buildPeterSiteSettingsRows({
  siteId,
  heroImageUrl,
  aboutImageUrl,
  flipMinSeconds = "3",
  flipMaxSeconds = "6",
}) {
  const entries = [
    ["memorial_name", "Peter Norman Tudhope Nelson", "Full memorial display name"],
    ["memorial_known_as", "Peter", "Day-to-day name"],
    ["memorial_pronouns", "he/him", "Pronouns"],
    ["memorial_birth_date", "1952-06-14", "Birth date"],
    ["memorial_death_date", "2026-03-24", "Passing date"],
    ["hero_image_url", heroImageUrl ?? "", "Homepage oval portrait URL"],
    ["about_image_url", aboutImageUrl ?? "", "About page square portrait URL"],
    ["about_summary", "A life of love, laughter, and lasting impact", "About page subtitle"],
    [
      "about_intro",
      "Peter was a devoted husband, loving father, and cherished friend to many. His warmth, wisdom, and unwavering kindness touched the lives of everyone who had the privilege of knowing him.",
      "About intro paragraph",
    ],
    ["about_poem_title", "Build Me a Son", "Featured poem title"],
    ["about_poem_body", PETER_ABOUT_POEM_BODY, "Featured poem body"],
    ["about_poem_attribution", "General Douglas MacArthur", "Featured poem attribution"],
    [
      "about_family_note",
      "Peter is survived by his loving wife Elaine and their children Bryan, Nadine, and John.\n\nTogether, they invite you to join them in celebrating Peter's life and the lasting legacy of love he leaves behind.",
      "Beloved family section",
    ],
    [
      "about_service_details",
      "Monday, 30 March 2026\n11:00 AM - 12:30 PM\nThe Riverside Manor, 101 Leeuwkop Rd, Sunninghill, Sandton\n\nA simple ceremony followed by time to share memories together over refreshments.",
      "Celebration of Life details",
    ],
    [
      "footer_tribute_line",
      "A tribute by Elaine, Bryan, Nadine, and John. Made with love.",
      "Per-site footer tribute line",
    ],
    ["show_botanical_motifs", "true", "Render decorative botanical hydrangea motifs"],
    ["memory_flip_min_seconds", String(flipMinSeconds), "Minimum seconds between memory card flips"],
    ["memory_flip_max_seconds", String(flipMaxSeconds), "Maximum seconds between memory card flips"],
  ]

  return entries.map(([key, value, description]) => ({
    site_id: siteId,
    key,
    value,
    description,
  }))
}
