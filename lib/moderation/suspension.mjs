export const PLATFORM_MODERATION_ROLES = ["platform_owner", "platform_admin"]

export const SUSPENSION_REASON_CODES = [
  "abusive_behavior",
  "harassment",
  "hate_speech",
  "spam",
  "impersonation",
  "illegal_content",
  "other_policy_violation",
]

export const REACTIVATION_REASON_CODES = [
  "appeal_upheld",
  "manual_review_cleared",
  "owner_override",
]

const REASON_CODE_LABELS = {
  abusive_behavior: "Abusive behavior",
  harassment: "Harassment",
  hate_speech: "Hate speech",
  spam: "Spam",
  impersonation: "Impersonation",
  illegal_content: "Illegal content",
  other_policy_violation: "Other policy violation",
  appeal_upheld: "Appeal upheld",
  manual_review_cleared: "Manual review cleared",
  owner_override: "Owner override",
}

/**
 * @param {readonly string[]} roles
 */
export function hasPlatformModerationAccess(roles) {
  return roles.some((role) => PLATFORM_MODERATION_ROLES.includes(role))
}

/**
 * @param {string} value
 */
export function isSuspensionReasonCode(value) {
  return SUSPENSION_REASON_CODES.includes(value)
}

/**
 * @param {string} value
 */
export function isReactivationReasonCode(value) {
  return REACTIVATION_REASON_CODES.includes(value)
}

/**
 * @param {string | null | undefined} note
 */
function normalizeOptionalNote(note) {
  const cleaned = String(note ?? "").trim()
  return cleaned.length > 0 ? cleaned : null
}

/**
 * @param {string} reasonCode
 */
export function toModerationReasonLabel(reasonCode) {
  return REASON_CODE_LABELS[reasonCode] ?? reasonCode
}

/**
 * @param {{
 *   timestamp: string
 *   reasonCode: string
 *   reasonNote?: string | null
 *   actorId: string
 * }} input
 */
export function buildSuspensionState(input) {
  if (!isSuspensionReasonCode(input.reasonCode)) {
    throw new Error(`Invalid suspension reason code: ${input.reasonCode}`)
  }

  return {
    is_suspended: true,
    suspended_at: input.timestamp,
    suspension_reason_code: input.reasonCode,
    suspension_reason_note: normalizeOptionalNote(input.reasonNote),
    suspended_by: input.actorId,
    suspension_updated_at: input.timestamp,
  }
}

/**
 * @param {{ timestamp: string }} input
 */
export function buildReactivationState(input) {
  return {
    is_suspended: false,
    suspended_at: null,
    suspension_reason_code: null,
    suspension_reason_note: null,
    suspended_by: null,
    suspension_updated_at: input.timestamp,
  }
}
