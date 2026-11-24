export const PREVIEW_VISITOR_COOKIE_NAME = "oe_preview_visitor"

export function isVisitorPreviewForSite(
  cookieValue: string | null | undefined,
  siteSlug: string | null | undefined,
): boolean {
  const normalizedCookie = typeof cookieValue === "string" ? cookieValue.trim().toLowerCase() : ""
  const normalizedSlug = typeof siteSlug === "string" ? siteSlug.trim().toLowerCase() : ""
  return Boolean(normalizedCookie && normalizedSlug && normalizedCookie === normalizedSlug)
}
