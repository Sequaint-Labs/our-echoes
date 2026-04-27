/**
 * @typedef {"bug" | "suggestion" | "other"} FeedbackType
 *
 * @typedef {{
 *   pathname?: string | null
 *   search?: string | null
 *   siteSlug?: string | null
 *   context?: string | null
 * }} FeedbackOpenedEventInput
 *
 * @typedef {FeedbackOpenedEventInput & {
 *   feedbackType?: FeedbackType | null
 *   isAuthenticated?: boolean | null
 *   message?: string | null
 *   userEmail?: string | null
 *   userId?: string | null
 *   pageUrl?: string | null
 *   userAgent?: string | null
 * }} FeedbackSubmittedEventInput
 */

/**
 * Max characters retained when sending the raw feedback message to PostHog.
 * PostHog event property values are stored as plain strings; we cap at 2000
 * chars so a single rambling submission can't blow up the event payload.
 */
const FEEDBACK_MESSAGE_MAX = 2000

export const FEEDBACK_OPENED_EVENT = "feedback_opened"
export const FEEDBACK_SUBMITTED_EVENT = "feedback_submitted"

/**
 * @param {unknown} value
 * @returns {string}
 */
function normalizePathname(value) {
  if (typeof value !== "string") return "/"
  const trimmed = value.trim()
  if (!trimmed) return "/"
  const withoutQuery = trimmed.split("?")[0]?.split("#")[0] ?? "/"
  return withoutQuery.startsWith("/") ? withoutQuery : `/${withoutQuery}`
}

/**
 * @param {unknown} value
 * @returns {string | null}
 */
function normalizeSearch(value) {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed || trimmed === "?") return null
  const withPrefix = trimmed.startsWith("?") ? trimmed : `?${trimmed}`
  return withPrefix.slice(0, 256)
}

/**
 * @param {unknown} value
 * @returns {string | null}
 */
function normalizeSiteSlug(value) {
  if (typeof value !== "string") return null
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .slice(0, 80)
  return slug || null
}

/**
 * @param {unknown} value
 * @returns {string}
 */
function normalizeContext(value) {
  if (typeof value !== "string") return "feedback_dialog"
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80)
  return normalized || "feedback_dialog"
}

/**
 * @param {unknown} value
 * @returns {FeedbackType | null}
 */
function normalizeFeedbackType(value) {
  if (value === "bug" || value === "suggestion" || value === "other") return value
  return null
}

/**
 * @param {FeedbackOpenedEventInput} [input]
 * @returns {Record<string, unknown>}
 */
export function buildFeedbackOpenedEventProperties(input = {}) {
  const pathname = normalizePathname(input.pathname)
  const search = normalizeSearch(input.search)
  const siteSlug = normalizeSiteSlug(input.siteSlug)
  const context = normalizeContext(input.context)

  return {
    context,
    route: pathname,
    ...(search ? { route_search: search } : {}),
    ...(siteSlug ? { site_slug: siteSlug } : {}),
  }
}

/**
 * @param {FeedbackSubmittedEventInput} [input]
 * @returns {Record<string, unknown>}
 */
export function buildFeedbackSubmittedEventProperties(input = {}) {
  const feedbackType = normalizeFeedbackType(input.feedbackType)
  const isAuthenticated = input.isAuthenticated === true

  const messageRaw = typeof input.message === "string" ? input.message.trim() : ""
  const message = messageRaw ? messageRaw.slice(0, FEEDBACK_MESSAGE_MAX) : null
  const messageTruncated = Boolean(message && messageRaw.length > FEEDBACK_MESSAGE_MAX)

  const userEmail = typeof input.userEmail === "string" && input.userEmail.trim()
    ? input.userEmail.trim().slice(0, 320)
    : null
  const userId = typeof input.userId === "string" && input.userId.trim()
    ? input.userId.trim().slice(0, 64)
    : null
  const pageUrl = typeof input.pageUrl === "string" && input.pageUrl.trim()
    ? input.pageUrl.trim().slice(0, 1024)
    : null
  const userAgent = typeof input.userAgent === "string" && input.userAgent.trim()
    ? input.userAgent.trim().slice(0, 512)
    : null

  return {
    ...buildFeedbackOpenedEventProperties(input),
    ...(feedbackType ? { feedback_type: feedbackType } : {}),
    is_authenticated: isAuthenticated,
    ...(message ? { feedback_message: message } : {}),
    ...(messageTruncated ? { feedback_message_truncated: true } : {}),
    ...(userEmail ? { user_email: userEmail } : {}),
    ...(userId ? { user_id: userId } : {}),
    ...(pageUrl ? { page_url: pageUrl } : {}),
    ...(userAgent ? { user_agent: userAgent } : {}),
  }
}
