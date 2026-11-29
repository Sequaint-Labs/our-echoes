// Pure ESM helper for constructing tenant-scoped outbound notification URLs.

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
const CUSTOM_HOST_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/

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

export function resolveTenantNotificationOrigin({
  siteSlug,
  primaryCustomDomain,
  fallbackSiteUrl,
}) {
  const cleanFallback =
    typeof fallbackSiteUrl === "string" && fallbackSiteUrl.trim()
      ? fallbackSiteUrl.trim().replace(/\/+$/, "")
      : "https://www.ourechoes.org"

  if (isLocalhostOrigin(cleanFallback)) {
    return cleanFallback
  }

  const normalizedCustomHost =
    typeof primaryCustomDomain === "string"
      ? primaryCustomDomain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "")
      : ""
  if (normalizedCustomHost && CUSTOM_HOST_RE.test(normalizedCustomHost)) {
    return `https://${normalizedCustomHost}`
  }

  const normalizedSlug =
    typeof siteSlug === "string" ? siteSlug.trim().toLowerCase() : ""

  if (!normalizedSlug || !SLUG_RE.test(normalizedSlug)) {
    return cleanFallback
  }

  return `https://${normalizedSlug}.ourechoes.org`
}

export function buildNotificationViewUrl({
  siteSlug,
  primaryCustomDomain,
  fallbackSiteUrl,
  contentType,
  contentId,
  includeItemQuery = false,
}) {
  const origin = resolveTenantNotificationOrigin({
    siteSlug,
    primaryCustomDomain,
    fallbackSiteUrl,
  })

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
