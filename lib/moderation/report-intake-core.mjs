export const VALID_REPORT_KINDS = Object.freeze(["abuse_report", "feedback"])

export const VALID_ABUSE_CATEGORIES = Object.freeze([
  "living_person_or_fake",
  "unauthorized_family_dispute",
  "harassment_or_abuse",
  "copyright_or_illegal",
  "shield_quarantine",
  "quota_extension_request",
  "other",
])

export const VALID_FEEDBACK_CATEGORIES = Object.freeze(["bug", "suggestion", "other"])

export const VALID_REPORT_STATUSES = Object.freeze([
  "open",
  "investigating",
  "resolved",
  "dismissed",
])

export const NEW_SITE_ESCALATION_WINDOW_MS = 7 * 24 * 60 * 60 * 1000
export const NEW_SITE_DISTINCT_REPORT_THRESHOLD = 3

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function normalizeSafeReportUrl(raw) {
  if (typeof raw !== "string") return null
  const trimmed = raw.trim().slice(0, 1000)
  if (!trimmed) return null
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed
  }
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString().slice(0, 1000)
    }
  } catch {
    return null
  }
  return null
}

function normalizeReporterIdentity(report) {
  if (!report || typeof report !== "object") return null
  if (typeof report.reporter_user_id === "string" && report.reporter_user_id.trim()) {
    return `user:${report.reporter_user_id.trim()}`
  }
  if (typeof report.reporterKey === "string" && report.reporterKey.trim()) {
    return `anon:${report.reporterKey.trim()}`
  }
  const metaFingerprint = report.metadata?.reporterFingerprint
  if (typeof metaFingerprint === "string" && metaFingerprint.trim()) {
    return `anon:${metaFingerprint.trim()}`
  }
  if (typeof report.reporter_email === "string" && report.reporter_email.trim()) {
    return `email:${report.reporter_email.trim().toLowerCase()}`
  }
  return "anon:unattributed"
}

export function evaluateNewlyPublishedSiteAutoEscalation({
  site,
  existingReports = [],
  currentReporter = null,
  now = new Date(),
} = {}) {
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime()
  const publishedAtRaw = site?.published_at ?? null
  if (!publishedAtRaw) {
    return {
      isNewlyPublished: false,
      distinctReportCount: 0,
      shouldEscalateUrgent: false,
      shouldPlaceAutoDisputeHold: false,
    }
  }

  const publishedMs = new Date(publishedAtRaw).getTime()
  if (!Number.isFinite(publishedMs) || publishedMs > nowMs) {
    return {
      isNewlyPublished: false,
      distinctReportCount: 0,
      shouldEscalateUrgent: false,
      shouldPlaceAutoDisputeHold: false,
    }
  }

  const ageMs = nowMs - publishedMs
  const isNewlyPublished = ageMs < NEW_SITE_ESCALATION_WINDOW_MS

  const distinctReporters = new Set()
  for (const r of existingReports ?? []) {
    if (!r || (r.kind && r.kind !== "abuse_report")) continue
    if (r.status === "dismissed") continue
    if (r.category === "quota_extension_request") continue
    const key = normalizeReporterIdentity(r)
    if (key) distinctReporters.add(key)
  }

  if (currentReporter) {
    const incomingKey =
      normalizeReporterIdentity(currentReporter) ?? `incoming:${distinctReporters.size + 1}`
    distinctReporters.add(incomingKey)
  }

  const distinctReportCount = distinctReporters.size
  const shouldEscalateUrgent =
    isNewlyPublished && distinctReportCount >= NEW_SITE_DISTINCT_REPORT_THRESHOLD

  return {
    isNewlyPublished,
    ageDays: Number((ageMs / (24 * 60 * 60 * 1000)).toFixed(2)),
    distinctReportCount,
    shouldEscalateUrgent,
    shouldPlaceAutoDisputeHold: shouldEscalateUrgent,
  }
}

export function validatePlatformReportInput(input) {
  const kind = typeof input?.kind === "string" ? input.kind.trim() : ""
  if (!VALID_REPORT_KINDS.includes(kind)) {
    return { ok: false, error: "Report kind must be abuse_report or feedback." }
  }

  const rawCategory = typeof input?.category === "string" ? input.category.trim() : "other"
  const allowedCategories =
    kind === "feedback" ? VALID_FEEDBACK_CATEGORIES : VALID_ABUSE_CATEGORIES
  const category = allowedCategories.includes(rawCategory) ? rawCategory : "other"

  const message = typeof input?.message === "string" ? input.message.trim() : ""
  if (message.length < 3) {
    return { ok: false, error: "Please provide a brief description so our team can help." }
  }
  if (message.length > 5000) {
    return { ok: false, error: "Message must be 5,000 characters or fewer." }
  }

  const rawEmail =
    typeof input?.reporterEmail === "string" ? input.reporterEmail.trim().toLowerCase() : ""
  if (rawEmail && !EMAIL_RE.test(rawEmail)) {
    return { ok: false, error: "Please enter a valid contact email address or leave it blank." }
  }

  const pageUrl = normalizeSafeReportUrl(input?.pageUrl)

  const siteId =
    typeof input?.siteId === "string" && input.siteId.trim() ? input.siteId.trim() : null
  const siteSlug =
    typeof input?.siteSlug === "string" && input.siteSlug.trim()
      ? input.siteSlug.trim().toLowerCase()
      : null
  const contentType =
    typeof input?.contentType === "string" && input.contentType.trim()
      ? input.contentType.trim()
      : null
  const contentId =
    typeof input?.contentId === "string" && input.contentId.trim()
      ? input.contentId.trim()
      : null

  return {
    ok: true,
    value: {
      kind,
      category,
      message,
      reporterEmail: rawEmail || null,
      pageUrl,
      siteId,
      siteSlug,
      contentType,
      contentId,
    },
  }
}

export function buildPublicReportSubmissionInput(input, { reporterFingerprint = null } = {}) {
  const rawCategory = typeof input?.category === "string" ? input.category.trim() : "other"
  const safeCategory = rawCategory === "shield_quarantine" ? "other" : rawCategory
  return {
    kind: input?.kind,
    category: safeCategory,
    message: input?.message,
    reporterEmail: input?.reporterEmail ?? null,
    siteId: input?.siteId ?? null,
    siteSlug: input?.siteSlug ?? null,
    contentType: input?.contentType ?? null,
    contentId: input?.contentId ?? null,
    pageUrl: input?.pageUrl ?? null,
    reporterFingerprint,
  }
}

export async function submitPlatformReportWithDeps(deps, input) {
  const { authClient, adminClientFactory, logActivity, now = new Date() } = deps
  const validated = validatePlatformReportInput(input)
  if (!validated.ok) return validated

  const payload = validated.value
  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: "Server is missing Supabase service role credentials." }
  }

  let reporterUserId = null
  let reporterEmail = payload.reporterEmail
  if (authClient?.auth?.getUser) {
    try {
      const { data } = await authClient.auth.getUser()
      if (data?.user?.id) {
        reporterUserId = data.user.id
        if (!reporterEmail && typeof data.user.email === "string") {
          reporterEmail = data.user.email.trim().toLowerCase()
        }
      }
    } catch {
      // Anonymous submissions remain valid.
    }
  }

  let resolvedSite = null
  if (payload.siteId) {
    const { data } = await admin
      .from("sites")
      .select("id, slug, published_at, dispute_hold_at")
      .eq("id", payload.siteId)
      .maybeSingle()
    resolvedSite = data ?? { id: payload.siteId, slug: payload.siteSlug, published_at: null }
  } else if (payload.siteSlug) {
    const { data } = await admin
      .from("sites")
      .select("id, slug, published_at, dispute_hold_at")
      .eq("slug", payload.siteSlug)
      .maybeSingle()
    resolvedSite = data ?? null
  }

  const resolvedSiteId = resolvedSite?.id ?? null
  let isUrgent =
    Boolean(input?.isUrgent)
    || payload.category === "living_person_or_fake"
    || payload.category === "shield_quarantine"
  let autoHoldApplied = false

  if (
    payload.kind === "abuse_report"
    && payload.category !== "quota_extension_request"
    && resolvedSiteId
    && resolvedSite
  ) {
    const { data: priorReports } = await admin
      .from("platform_reports")
      .select("id, kind, category, status, reporter_user_id, reporter_email, metadata")
      .eq("site_id", resolvedSiteId)
      .eq("kind", "abuse_report")

    const escalation = evaluateNewlyPublishedSiteAutoEscalation({
      site: resolvedSite,
      existingReports: priorReports ?? [],
      currentReporter: {
        reporter_user_id: reporterUserId,
        reporter_email: reporterEmail,
        reporterKey: input?.reporterFingerprint ?? null,
      },
      now,
    })

    if (escalation.shouldEscalateUrgent) {
      isUrgent = true
      if (!resolvedSite.dispute_hold_at && escalation.shouldPlaceAutoDisputeHold) {
        const nowIso = (now instanceof Date ? now : new Date(now)).toISOString()
        await admin
          .from("sites")
          .update({
            dispute_hold_at: nowIso,
            dispute_hold_reason:
              "Auto-escalated for urgent Platform Admin review (>= 3 distinct reports within 7 days of publish).",
            updated_at: nowIso,
          })
          .eq("id", resolvedSiteId)
        autoHoldApplied = true
      }
    }
  }

  const reporterFingerprint =
    !reporterUserId && typeof input?.reporterFingerprint === "string" && input.reporterFingerprint.trim()
      ? input.reporterFingerprint.trim().slice(0, 128)
      : null

  const insertRow = {
    kind: payload.kind,
    category: payload.category,
    site_id: resolvedSiteId,
    content_type: payload.contentType,
    content_id: payload.contentId,
    reporter_user_id: reporterUserId,
    reporter_email: reporterEmail,
    message: payload.message,
    page_url: payload.pageUrl,
    is_urgent: isUrgent,
    status: "open",
    metadata: {
      ...(input?.metadata && typeof input.metadata === "object" ? input.metadata : {}),
      ...(reporterFingerprint ? { reporterFingerprint } : {}),
      ...(autoHoldApplied ? { autoDisputeHoldApplied: true } : {}),
    },
  }

  const { data: inserted, error: insertErr } = await admin
    .from("platform_reports")
    .insert(insertRow)
    .select("id, is_urgent")
    .single()

  if (insertErr) {
    return { ok: false, error: `Failed to submit report: ${insertErr.message}` }
  }

  if (logActivity) {
    try {
      await logActivity({
        userId: reporterUserId,
        action: "admin_action",
        targetType: resolvedSiteId ? "site" : "system",
        targetId: inserted?.id ?? resolvedSiteId,
        siteId: resolvedSiteId,
        details: {
          event: payload.kind === "feedback" ? "feedback_submitted" : "abuse_report_submitted",
          category: payload.category,
          isUrgent,
          autoHoldApplied,
        },
      })
    } catch (err) {
      console.error("[reports] Failed to log submission:", err)
    }
  }

  return {
    ok: true,
    reportId: inserted?.id ?? null,
    isUrgent,
    autoHoldApplied,
  }
}

export async function updatePlatformReportStatusWithDeps(deps, input) {
  const { authClient, adminClientFactory, logActivity } = deps
  const reportId = typeof input?.reportId === "string" ? input.reportId.trim() : ""
  if (!reportId) return { ok: false, error: "A report id is required." }

  const status = typeof input?.status === "string" ? input.status.trim() : ""
  if (!VALID_REPORT_STATUSES.includes(status)) {
    return { ok: false, error: "Invalid report status." }
  }

  const resolutionNote =
    typeof input?.resolutionNote === "string" && input.resolutionNote.trim()
      ? input.resolutionNote.trim().slice(0, 2000)
      : null

  const { data: userData } = await authClient.auth.getUser()
  const user = userData?.user ?? null
  if (!user) return { ok: false, error: "You must be signed in." }

  const { data: roleRows, error: roleErr } = await authClient
    .from("platform_memberships")
    .select("role, suspended_at")
    .eq("user_id", user.id)
  if (roleErr) {
    return { ok: false, error: "Could not verify platform permissions." }
  }
  const activeRoles = (roleRows ?? [])
    .filter((r) => !r.suspended_at)
    .map((r) => String(r.role))
    .filter((r) => r === "platform_owner" || r === "platform_admin")
  if (activeRoles.length === 0) {
    return { ok: false, error: "Only Platform Owner or Platform Admin can update reports." }
  }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: "Server is missing Supabase service role credentials." }
  }

  const isTerminal = status === "resolved" || status === "dismissed"
  const nowIso = new Date().toISOString()

  const { error: updateErr } = await admin
    .from("platform_reports")
    .update({
      status,
      resolution_note: resolutionNote,
      resolved_by: isTerminal ? user.id : null,
      resolved_at: isTerminal ? nowIso : null,
      updated_at: nowIso,
    })
    .eq("id", reportId)

  if (updateErr) {
    return { ok: false, error: `Failed to update report: ${updateErr.message}` }
  }

  if (logActivity) {
    try {
      await logActivity({
        userId: user.id,
        action: "admin_action",
        targetType: "system",
        targetId: reportId,
        details: {
          event: "platform_report_updated",
          status,
          hasResolutionNote: Boolean(resolutionNote),
        },
      })
    } catch (err) {
      console.error("[reports] Failed to log report update:", err)
    }
  }

  return { ok: true, reportId, status }
}
