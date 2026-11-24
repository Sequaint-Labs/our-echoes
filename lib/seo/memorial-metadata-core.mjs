export const VALID_MEMORIAL_ROUTES = Object.freeze([
  "/",
  "/about",
  "/gallery",
  "/messages",
  "/timeline",
])

export const GENERIC_PRIVACY_SAFE_DESCRIPTION =
  "A respectful space for families and friends to preserve memories on OurEchoes.org."

const PLATFORM_ROUTE_COPY = Object.freeze({
  "/": {
    title: "OurEchoes.org",
    description:
      "Create and manage respectful memorial sites where families can share memories, photos, and tributes.",
  },
  "/about": {
    title: "About | OurEchoes.org",
    description:
      "Learn about OurEchoes.org and how the platform helps families celebrate memorial stories.",
  },
  "/gallery": {
    title: "Photo Gallery | OurEchoes.org",
    description: "Browse cherished photos and videos shared in memory on OurEchoes.org.",
  },
  "/messages": {
    title: "Messages & Tributes | OurEchoes.org",
    description: "Read heartfelt messages and tributes shared in memory on OurEchoes.org.",
  },
  "/timeline": {
    title: "Life Timeline | OurEchoes.org",
    description:
      "Journey through the key moments and milestones of a life remembered on OurEchoes.org.",
  },
})

const LEGACY_HERO_PLACEHOLDERS = new Set([
  "/memorial-hero-placeholder.svg",
  "/peter-nelson-hero.png",
])

export function normalizeAccessMode(raw) {
  if (raw === "unlisted" || raw === "passcode" || raw === "members_only" || raw === "public") {
    return raw
  }
  return "public"
}

export function normalizeMemorialRoute(raw) {
  if (raw === "home" || raw === "/" || !raw) return "/"
  const withSlash = String(raw).startsWith("/") ? String(raw) : `/${raw}`
  if (VALID_MEMORIAL_ROUTES.includes(withSlash)) return withSlash
  return "/"
}

export function resolveSiteLifecycleAvailability(site) {
  if (!site) return "available"
  if (site.deleted_at) return "deleted"
  if (site.suspended_at) return "suspended"
  if (site.is_active === false) return "inactive"
  if (!site.published_at) return "unpublished"
  return "available"
}

export function isSiteSafeForPublicUnfurl(site) {
  if (!site) return false
  const availability = resolveSiteLifecycleAvailability(site)
  if (availability !== "available") return false
  const accessMode = normalizeAccessMode(site.access_mode)
  return accessMode === "public" || accessMode === "unlisted"
}

export function isSearchIndexingOptedIn(value) {
  if (typeof value === "boolean") return value
  if (typeof value === "string") return value.trim().toLowerCase() === "true"
  return false
}

export function isSiteEligibleForSearchIndexing(site, searchIndexingEnabled) {
  if (!site) return false
  if (resolveSiteLifecycleAvailability(site) !== "available") return false
  if (normalizeAccessMode(site.access_mode) !== "public") return false
  return isSearchIndexingOptedIn(searchIndexingEnabled)
}

function isBlockedLocalOrIpHost(hostname) {
  const lower = hostname.toLowerCase()
  if (
    lower === "localhost"
    || lower.endsWith(".localhost")
    || lower.endsWith(".local")
    || lower.endsWith(".internal")
    || lower.endsWith(".arpa")
  ) {
    return true
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(lower)) return true
  if (lower.includes(":")) return true
  return false
}

export function resolveSafePortraitUrl(rawUrl, options = {}) {
  if (typeof rawUrl !== "string") return null
  const trimmed = rawUrl.trim()
  if (!trimmed || LEGACY_HERO_PLACEHOLDERS.has(trimmed)) return null

  let parsed
  try {
    parsed = new URL(trimmed)
  } catch {
    return null
  }

  if (parsed.protocol !== "https:") return null
  if (parsed.username || parsed.password || parsed.port) return null

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, "")
  if (!hostname || isBlockedLocalOrIpHost(hostname)) return null

  let configuredSupabaseHost = null
  const supabaseUrlRaw = options?.supabaseUrl ?? process?.env?.NEXT_PUBLIC_SUPABASE_URL ?? ""
  if (typeof supabaseUrlRaw === "string" && supabaseUrlRaw.trim()) {
    try {
      configuredSupabaseHost = new URL(supabaseUrlRaw.trim()).hostname.toLowerCase()
    } catch {
      configuredSupabaseHost = null
    }
  }

  const isOurEchoesHost =
    hostname === "ourechoes.org" || hostname.endsWith(".ourechoes.org")
  const isSupabaseHost =
    (configuredSupabaseHost && hostname === configuredSupabaseHost)
    || hostname.endsWith(".supabase.co")

  if (isOurEchoesHost) {
    return parsed.toString()
  }

  if (isSupabaseHost && parsed.pathname.startsWith("/storage/v1/object/public/")) {
    return parsed.toString()
  }

  return null
}

function formatReadableDate(raw) {
  if (typeof raw !== "string") return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed)
  if (!isoMatch) return trimmed
  const year = Number(isoMatch[1])
  const monthIdx = Number(isoMatch[2]) - 1
  const day = Number(isoMatch[3])
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ]
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return trimmed
  return `${months[monthIdx]} ${day}, ${year}`
}

export function formatMemorialLifeDates(basics) {
  if (!basics || typeof basics !== "object") return null
  const birth = formatReadableDate(basics.memorialBirthDate)
  const death = formatReadableDate(basics.memorialDeathDate)
  if (birth && death) return `${birth} – ${death}`
  if (birth) return `Born ${birth}`
  if (death) return `Remembered ${death}`
  return null
}

function truncateText(value, maxLen = 200) {
  const normalized = String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
  if (normalized.length <= maxLen) return normalized
  return `${normalized.slice(0, maxLen - 1).trimEnd()}…`
}

function buildSectionTitle(route, personName) {
  const base = `Celebrating the Life of ${personName} | OurEchoes.org`
  if (route === "/about") return `About ${personName} — ${base}`
  if (route === "/gallery") return `Photo Gallery — ${base}`
  if (route === "/messages") return `Messages & Tributes — ${base}`
  if (route === "/timeline") return `Life Timeline — ${base}`
  return base
}

function buildMemorialDescription(route, personName, basics) {
  const dateRange = formatMemorialLifeDates(basics)
  const rawSummary = typeof basics?.aboutSummary === "string" ? basics.aboutSummary.trim() : ""
  const isSeededDefault = rawSummary.startsWith("A place to share memories")
  const customSummary = rawSummary && !isSeededDefault ? rawSummary : ""
  const quote = typeof basics?.heroQuote === "string" ? basics.heroQuote.trim() : ""

  const routeFallback =
    route === "/gallery"
      ? `Browse cherished photos and videos celebrating the life of ${personName} on OurEchoes.org.`
      : route === "/messages"
        ? `Read heartfelt messages and tributes celebrating the life of ${personName} on OurEchoes.org.`
        : route === "/timeline"
          ? `Explore the life milestones and memories of ${personName} on OurEchoes.org.`
          : route === "/about"
            ? `Read the life story and remembrance details for ${personName} on OurEchoes.org.`
            : `Share and revisit cherished memories, photos, and tributes celebrating the life of ${personName} on OurEchoes.org.`

  const body = customSummary || (route === "/" && quote ? `“${quote}”` : "") || routeFallback
  const combined = dateRange ? `${dateRange} · ${body}` : body
  return truncateText(combined, 200)
}

export function buildPrivacySafeGenericMetadata() {
  return {
    title: "OurEchoes.org",
    description: GENERIC_PRIVACY_SAFE_DESCRIPTION,
    robots: {
      index: false,
      follow: false,
    },
    openGraph: {
      title: "OurEchoes.org",
      description: GENERIC_PRIVACY_SAFE_DESCRIPTION,
      type: "website",
    },
    twitter: {
      card: "summary",
      title: "OurEchoes.org",
      description: GENERIC_PRIVACY_SAFE_DESCRIPTION,
    },
  }
}

/**
 * @param {{
 *   route?: string,
 *   site?: Record<string, any> | null,
 *   basics?: Record<string, any> | null,
 *   searchIndexingEnabled?: boolean,
 *   siteOrigin?: string,
 * }} [options]
 */
export function buildMemorialMetadata({
  route = "/",
  site = null,
  basics = null,
  searchIndexingEnabled = false,
  siteOrigin = "",
} = {}) {
  const normalizedRoute = normalizeMemorialRoute(route)
  const cleanOrigin =
    typeof siteOrigin === "string" && siteOrigin.trim()
      ? siteOrigin.trim().replace(/\/+$/, "")
      : ""

  if (!site) {
    const copy = PLATFORM_ROUTE_COPY[normalizedRoute] ?? PLATFORM_ROUTE_COPY["/"]
    const canonicalUrl = cleanOrigin
      ? `${cleanOrigin}${normalizedRoute === "/" ? "" : normalizedRoute}`
      : undefined
    return {
      title: copy.title,
      description: copy.description,
      robots: {
        index: true,
        follow: true,
      },
      openGraph: {
        title: copy.title,
        description: copy.description,
        type: "website",
        ...(canonicalUrl ? { url: canonicalUrl } : {}),
      },
      twitter: {
        card: "summary_large_image",
        title: copy.title,
        description: copy.description,
      },
    }
  }

  if (!isSiteSafeForPublicUnfurl(site)) {
    return buildPrivacySafeGenericMetadata()
  }

  const personName =
    (typeof basics?.memorialName === "string" && basics.memorialName.trim())
    || (typeof site.name === "string" && site.name.trim())
    || String(site.slug || "Memorial").trim()

  const title = buildSectionTitle(normalizedRoute, personName)
  const ogTitle = `Celebrating the Life of ${personName} | OurEchoes.org`
  const description = buildMemorialDescription(normalizedRoute, personName, basics)
  const ogPath = `/api/og?site=${encodeURIComponent(site.slug)}`
  const ogImageUrl = cleanOrigin ? `${cleanOrigin}${ogPath}` : ogPath
  const allowIndex = isSiteEligibleForSearchIndexing(site, searchIndexingEnabled)

  return {
    title,
    description,
    robots: allowIndex
      ? { index: true, follow: true }
      : { index: false, follow: false },
    openGraph: {
      title: normalizedRoute === "/" ? ogTitle : title,
      description,
      type: "website",
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: `Celebrating the Life of ${personName}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: normalizedRoute === "/" ? ogTitle : title,
      description,
      images: [ogImageUrl],
    },
  }
}

export function filterSitemapEligibleSites(sites, indexedSiteIds) {
  const optedInSet =
    indexedSiteIds instanceof Set
      ? indexedSiteIds
      : new Set(Array.isArray(indexedSiteIds) ? indexedSiteIds : [])

  return (sites ?? []).filter((site) => {
    if (!site?.id || !site?.slug) return false
    return isSiteEligibleForSearchIndexing(site, optedInSet.has(site.id))
  })
}
