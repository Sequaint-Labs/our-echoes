export const SHIELD_QUARANTINE_PREFIX = "[Moderation Shield]"

const URL_PATTERN = /\bhttps?:\/\/[^\s<>"')]+/gi

const SHORTENER_OR_SCAM_HOST_PATTERNS = [
  /\b(?:bit\.ly|tinyurl\.com|t\.co|rb\.gy|is\.gd|cutt\.ly|shorturl\.at)\//i,
  /\b(?:t\.me|telegram\.me|wa\.me)\/[A-Za-z0-9_+]+/i,
]

const SCAM_PHRASE_PATTERNS = [
  /\b(?:seed\s+phrase|connect\s+(?:your\s+)?wallet|crypto\s+airdrop|claim\s+your\s+(?:free\s+)?(?:reward|bonus|btc|eth|usdt)|guaranteed\s+profit|forex\s+signals|whatsapp\s*\+\d{7,}|investment\s+recovery)\b/i,
  /\b(?:online\s+casino|free\s+spins\s+no\s+deposit|buy\s+cheap\s+(?:viagra|cialis)|escort\s+service)\b/i,
]

const SEVERE_ABUSE_PATTERNS = [
  /\b(?:kill\s+yourself|go\s+kill\s+yourself|kys\s+loser|burn\s+in\s+hell\s+(?:you|bitch|bastard|rot)|glad\s+(?:he|she|they)\s+(?:is\s+|are\s+)?dead|rot\s+in\s+piss|deserved\s+to\s+die)\b/i,
  /\b(?:n[i1!]gg(?:er|a)s?|f[a4@]gg?[o0]ts?|k[i1!]kes?|tr[a4@]nn(?:y|ies))\b/i,
]

const AUTOMATED_PAYLOAD_PATTERNS = [
  /<\s*script\b[^>]*>/i,
  /\bjavascript\s*:\s*[a-z0-9_$]+\s*\(/i,
  /\b(?:union\s+all\s+select|drop\s+table\s+public\.|pg_sleep\s*\()\b/i,
]

function extractTextInputs(input) {
  if (typeof input === "string") return [input]
  if (!input || typeof input !== "object") return []
  const parts = []
  if (typeof input.title === "string") parts.push(input.title)
  if (typeof input.text === "string") parts.push(input.text)
  if (typeof input.content === "string") parts.push(input.content)
  if (typeof input.caption === "string") parts.push(input.caption)
  if (Array.isArray(input.captions)) {
    for (const c of input.captions) {
      if (typeof c === "string") parts.push(c)
    }
  }
  return parts
}

export function screenSubmissionContent(input) {
  const segments = extractTextInputs(input)
  const combined = segments.join("\n").trim()
  if (!combined) {
    return {
      flagged: false,
      reasons: [],
      severity: "none",
      quarantineReason: null,
    }
  }

  const reasons = new Set()

  const urls = combined.match(URL_PATTERN) ?? []
  if (urls.length >= 3) {
    reasons.add("excessive_external_links")
  }

  for (const re of SHORTENER_OR_SCAM_HOST_PATTERNS) {
    if (re.test(combined)) {
      reasons.add("suspicious_redirect_or_messaging_link")
      break
    }
  }

  for (const re of SCAM_PHRASE_PATTERNS) {
    if (re.test(combined)) {
      reasons.add("scam_or_phishing_pattern")
      break
    }
  }

  for (const re of SEVERE_ABUSE_PATTERNS) {
    if (re.test(combined)) {
      reasons.add("severe_harassment_or_slur")
      break
    }
  }

  for (const re of AUTOMATED_PAYLOAD_PATTERNS) {
    if (re.test(combined)) {
      reasons.add("suspicious_automated_payload")
      break
    }
  }

  if (/(.)\1{60,}/.test(combined)) {
    reasons.add("automated_character_flood")
  }

  const reasonList = Array.from(reasons)
  if (reasonList.length === 0) {
    return {
      flagged: false,
      reasons: [],
      severity: "none",
      quarantineReason: null,
    }
  }

  const quarantineReason = `${SHIELD_QUARANTINE_PREFIX} Held automatically for Platform Admin safety review (${reasonList.join(", ")}).`
  return {
    flagged: true,
    reasons: reasonList,
    severity: "quarantine",
    quarantineReason,
  }
}

export function isShieldQuarantinedItem(item) {
  if (!item || typeof item !== "object") return false
  const reason = typeof item.rejection_reason === "string" ? item.rejection_reason : ""
  return reason.startsWith(SHIELD_QUARANTINE_PREFIX)
}

function tableConfigForContentType(contentType) {
  if (contentType === "media") {
    return {
      table: "media",
      select: "id, site_id, user_id, status, title, description, location",
      extractParts: (row) => [row.title, row.description, row.location],
    }
  }
  if (contentType === "message") {
    return {
      table: "messages",
      select: "id, site_id, user_id, status, title, content",
      extractParts: (row) => [row.title, row.content],
    }
  }
  if (contentType === "comment") {
    return {
      table: "comments",
      select: "id, site_id, user_id, status, comment_text",
      extractParts: (row) => [row.comment_text],
    }
  }
  return null
}

export async function screenAndQuarantineSubmissionWithDeps(deps, input) {
  const { adminClientFactory, logActivity } = deps
  const authorUserId =
    typeof input?.authorUserId === "string" && input.authorUserId.trim()
      ? input.authorUserId.trim()
      : null
  const contentType =
    typeof input?.contentType === "string" && input.contentType.trim()
      ? input.contentType.trim()
      : null
  const contentId =
    typeof input?.contentId === "string" && input.contentId.trim()
      ? input.contentId.trim()
      : null
  const requestedSiteId =
    typeof input?.siteId === "string" && input.siteId.trim() ? input.siteId.trim() : null

  const tableCfg = tableConfigForContentType(contentType)
  if (!authorUserId || !tableCfg || !contentId) {
    return {
      ok: true,
      quarantined: false,
      reasons: [],
      rejectionReason: null,
    }
  }

  let admin = null
  try {
    admin = adminClientFactory ? adminClientFactory() : null
  } catch {
    admin = null
  }
  if (!admin) {
    return {
      ok: true,
      quarantined: false,
      reasons: [],
      rejectionReason: null,
    }
  }

  // Always verify ownership and screen the authoritative stored database record
  // rather than trusting caller-supplied text for an arbitrary row ID.
  const { data: storedRow, error: fetchErr } = await admin
    .from(tableCfg.table)
    .select(tableCfg.select)
    .eq("id", contentId)
    .maybeSingle()

  if (fetchErr || !storedRow || storedRow.user_id !== authorUserId) {
    return {
      ok: true,
      quarantined: false,
      reasons: [],
      rejectionReason: null,
    }
  }

  if (requestedSiteId && storedRow.site_id && storedRow.site_id !== requestedSiteId) {
    return {
      ok: true,
      quarantined: false,
      reasons: [],
      rejectionReason: null,
    }
  }

  if (storedRow.status === "rejected") {
    return {
      ok: true,
      quarantined: false,
      reasons: [],
      rejectionReason: null,
    }
  }

  const storedParts = tableCfg.extractParts(storedRow).filter((v) => typeof v === "string" && v.trim())
  const screening = screenSubmissionContent({ captions: storedParts })

  if (!screening.flagged) {
    return {
      ok: true,
      quarantined: false,
      reasons: [],
      rejectionReason: null,
    }
  }

  const resolvedSiteId = storedRow.site_id ?? requestedSiteId ?? null

  await admin
    .from(tableCfg.table)
    .update({ status: "rejected", rejection_reason: screening.quarantineReason })
    .eq("id", contentId)

  const excerpt = storedParts.join(" — ").slice(0, 1000)

  await admin.from("platform_reports").insert({
    kind: "abuse_report",
    category: "shield_quarantine",
    site_id: resolvedSiteId,
    content_type: contentType,
    content_id: contentId,
    reporter_user_id: null,
    reporter_email: null,
    message: `Automated Moderation Shield quarantined submission (${screening.reasons.join(", ")}): ${excerpt}`,
    page_url: null,
    is_urgent: true,
    status: "open",
    metadata: {
      reasons: screening.reasons,
      authorUserId,
      quarantinedAt: new Date().toISOString(),
    },
  })

  if (logActivity) {
    try {
      await logActivity({
        userId: authorUserId,
        action: "admin_action",
        targetType: contentType ?? "system",
        targetId: contentId,
        siteId: resolvedSiteId,
        details: {
          event: "moderation_shield_quarantine",
          reasons: screening.reasons,
        },
      })
    } catch (err) {
      console.error("[content-shield] Failed to log quarantine:", err)
    }
  }

  return {
    ok: true,
    quarantined: true,
    reasons: screening.reasons,
    rejectionReason: screening.quarantineReason,
  }
}
