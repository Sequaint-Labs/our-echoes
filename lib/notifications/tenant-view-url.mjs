// Pure ESM helper for constructing tenant-scoped outbound notification URLs.

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

function isLocalhostOrigin(origin) {
  if (typeof origin !== "string" || !origin.trim()) return false
  try {
    const { hostname } = new URL(origin)
    const lower = hostname.toLowerCase()
    return (
      lower === "localhost" ||
      lower.endsWith(".localhost") ||
      lower === "127.0.0.1" ||
      lower === "::1" ||
      lower === "[::1]"
    )
  } catch {
    return false
  }
}

export function resolveTenantNotificationOrigin({ siteSlug, fallbackSiteUrl }) {
  const cleanFallback =
    typeof fallbackSiteUrl === "string" && fallbackSiteUrl.trim()
      ? fallbackSiteUrl.trim().replace(/\/+$/, "")
      : "https://www.ourechoes.org"

  const normalizedSlug =
    typeof siteSlug === "string" ? siteSlug.trim().toLowerCase() : ""

  if (!normalizedSlug || !SLUG_RE.test(normalizedSlug) || isLocalhostOrigin(cleanFallback)) {
    return cleanFallback
  }

  return `https://${normalizedSlug}.ourechoes.org`
}

export function buildNotificationViewUrl({
  siteSlug,
  fallbackSiteUrl,
  contentType,
  contentId,
  includeItemQuery = false,
}) {
  const origin = resolveTenantNotificationOrigin({ siteSlug, fallbackSiteUrl })

  if (contentType === "media") {
    if (includeItemQuery && contentId) {
      return `${origin}/gallery?item=${encodeURIComponent(contentId)}`
    }
    return `${origin}/gallery`
  }

  if (contentType === "message") {
    return contentId
      ? `${origin}/messages#${encodeURIComponent(contentId)}`
      : `${origin}/messages`
  }

  return `${origin}/messages`
}
