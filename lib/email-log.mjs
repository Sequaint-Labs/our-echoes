// Pure helpers for building email_logs rows. Extracted so we can unit-test
// the insert payload without spinning up Supabase or Resend.

const DEFAULT_METADATA_LIMIT = 40
const DEFAULT_STRING_LIMIT = 400

export function truncateString(value, max = DEFAULT_STRING_LIMIT) {
  if (typeof value !== "string") return value
  return value.length > max ? `${value.slice(0, max)}...` : value
}

export function sanitizeMetadata(metadata) {
  if (!metadata) return null
  const entries = Object.entries(metadata)
  if (entries.length === 0) return null

  return entries.slice(0, DEFAULT_METADATA_LIMIT).reduce((acc, [key, value]) => {
    if (typeof value === "string") {
      acc[key] = truncateString(value)
      return acc
    }
    if (value instanceof Error) {
      acc[key] = { name: value.name, message: truncateString(value.message) }
      return acc
    }
    acc[key] = value
    return acc
  }, {})
}

/**
 * Build the row that should be inserted into public.email_logs.
 *
 * Statuses:
 *   - "sent"   provider accepted the message
 *   - "failed" provider rejected or threw
 *   - "mock"   no provider configured (dev / preview)
 */
export function buildEmailLogRow(params) {
  const {
    to,
    subject,
    emailType,
    status,
    errorMessage,
    relatedContentType,
    relatedContentId,
    recipientUserId,
    siteId,
    metadata,
  } = params

  return {
    recipient_email: to,
    recipient_user_id: recipientUserId || null,
    email_type: emailType,
    subject,
    status,
    error_message: errorMessage || null,
    site_id: siteId || null,
    metadata: sanitizeMetadata({
      relatedContentType: relatedContentType ?? null,
      relatedContentId: relatedContentId ?? null,
      ...(metadata || {}),
    }),
  }
}
