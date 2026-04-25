import type { SupabaseClient } from "@supabase/supabase-js"
import {
  inferFailureReasonCode,
  normalizeDateRangeDays,
  normalizeFailureReasonCode,
  summarizeMediaUsageDaily,
} from "@/lib/reporting/media-usage.mjs"

type AnySupabaseClient = SupabaseClient<any, "public", any>

type SiteRow = {
  id: string
  slug: string
  name: string
}

type DailyUsageRow = {
  site_id: string | null
  usage_date: string | null
  photo_upload_count: number | null
  video_upload_count: number | null
  upload_failure_count: number | null
  storage_bytes: number | null
  upload_failure_reason_counts: Record<string, number> | null
}

type LegacyMediaRow = {
  site_id: string | null
  media_type: "photo" | "video"
  created_at: string
  file_size_bytes?: number | null
  thumbnail_size_bytes?: number | null
}

type LegacyFailureRow = {
  site_id: string | null
  created_at: string
  details?: Record<string, unknown> | null
}

export type MediaReportingSnapshot = ReturnType<typeof summarizeMediaUsageDaily>

export type MediaReportingResult = {
  days: number
  sinceDate: string
  source: "daily_aggregate" | "legacy_fallback"
  snapshot: MediaReportingSnapshot
}

function asIsoDaysAgo(days: number): string {
  const now = new Date()
  now.setDate(now.getDate() - days)
  return now.toISOString()
}

function asDateKey(isoDate: string): string {
  return isoDate.slice(0, 10)
}

function isSchemaMissingError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false
  const message = "message" in error && typeof error.message === "string" ? error.message : ""
  const code = "code" in error && typeof error.code === "string" ? error.code : ""
  return (
    code === "PGRST205"
    || code === "PGRST204"
    || code === "42703"
    || message.includes("relation")
    || message.includes("column")
    || message.includes("schema cache")
    || message.includes("does not exist")
  )
}

function toReasonCounts(details: LegacyFailureRow["details"]): Record<string, number> {
  if (!details || typeof details !== "object") return { unknown: 1 }

  const reasonCode = typeof details.reason_code === "string" ? details.reason_code : null
  if (reasonCode) return { [normalizeFailureReasonCode(reasonCode)]: 1 }

  const reason = typeof details.reason === "string" ? details.reason : ""
  return { [inferFailureReasonCode(reason)]: 1 }
}

function toDailyUsageRowsFromLegacy(input: {
  mediaRows: LegacyMediaRow[]
  failureRows: LegacyFailureRow[]
}): DailyUsageRow[] {
  const bucket = new Map<string, DailyUsageRow>()

  const ensureRow = (siteId: string, usageDate: string) => {
    const key = `${siteId}:${usageDate}`
    const existing = bucket.get(key)
    if (existing) return existing

    const created: DailyUsageRow = {
      site_id: siteId,
      usage_date: usageDate,
      photo_upload_count: 0,
      video_upload_count: 0,
      upload_failure_count: 0,
      storage_bytes: 0,
      upload_failure_reason_counts: {},
    }
    bucket.set(key, created)
    return created
  }

  for (const row of input.mediaRows) {
    if (!row.site_id || !row.created_at) continue
    const usageDate = asDateKey(row.created_at)
    const target = ensureRow(row.site_id, usageDate)
    if (row.media_type === "video") target.video_upload_count = (target.video_upload_count ?? 0) + 1
    else target.photo_upload_count = (target.photo_upload_count ?? 0) + 1
    const fileBytes = Number(row.file_size_bytes ?? 0)
    const thumbBytes = Number(row.thumbnail_size_bytes ?? 0)
    target.storage_bytes = (target.storage_bytes ?? 0) + (Number.isFinite(fileBytes) ? fileBytes : 0) + (Number.isFinite(thumbBytes) ? thumbBytes : 0)
  }

  for (const row of input.failureRows) {
    if (!row.site_id || !row.created_at) continue
    const usageDate = asDateKey(row.created_at)
    const target = ensureRow(row.site_id, usageDate)
    target.upload_failure_count = (target.upload_failure_count ?? 0) + 1
    const nextCounts = toReasonCounts(row.details)
    const reasonCounts = target.upload_failure_reason_counts ?? {}
    for (const [reason, count] of Object.entries(nextCounts)) {
      reasonCounts[reason] = (reasonCounts[reason] || 0) + count
    }
    target.upload_failure_reason_counts = reasonCounts
  }

  return Array.from(bucket.values())
}

async function queryLegacyMediaRows(
  admin: AnySupabaseClient,
  sinceIso: string,
): Promise<LegacyMediaRow[]> {
  const withSizes = await admin
    .from("media")
    .select("site_id, media_type, created_at, file_size_bytes, thumbnail_size_bytes")
    .gte("created_at", sinceIso)

  if (!withSizes.error) return (withSizes.data ?? []) as LegacyMediaRow[]
  if (!isSchemaMissingError(withSizes.error)) throw withSizes.error

  const baseRows = await admin
    .from("media")
    .select("site_id, media_type, created_at")
    .gte("created_at", sinceIso)

  if (baseRows.error) throw baseRows.error
  return (baseRows.data ?? []) as LegacyMediaRow[]
}

export async function getMediaReportingSnapshot(
  admin: AnySupabaseClient,
  rawDays: unknown,
): Promise<MediaReportingResult> {
  const days = normalizeDateRangeDays(rawDays, 30)
  const sinceIso = asIsoDaysAgo(days)
  const sinceDate = asDateKey(sinceIso)

  const sitesResult = await admin
    .from("sites")
    .select("id, slug, name, is_active")
    .eq("is_active", true)
    .order("name", { ascending: true })

  if (sitesResult.error) throw sitesResult.error

  const sites = (sitesResult.data ?? []).map((site) => ({
    id: site.id,
    slug: site.slug,
    name: site.name,
  })) as SiteRow[]

  const dailyResult = await admin
    .from("media_usage_daily")
    .select(
      "site_id, usage_date, photo_upload_count, video_upload_count, upload_failure_count, storage_bytes, upload_failure_reason_counts",
    )
    .gte("usage_date", sinceDate)

  if (!dailyResult.error) {
    return {
      days,
      sinceDate,
      source: "daily_aggregate",
      snapshot: summarizeMediaUsageDaily({
        sites,
        dailyRows: (dailyResult.data ?? []) as DailyUsageRow[],
      }),
    }
  }

  if (!isSchemaMissingError(dailyResult.error)) {
    throw dailyResult.error
  }

  const [mediaRows, failedRowsResult] = await Promise.all([
    queryLegacyMediaRows(admin, sinceIso),
    admin
      .from("activity_logs")
      .select("site_id, created_at, details")
      .eq("action", "media_upload_failed")
      .gte("created_at", sinceIso),
  ])

  if (failedRowsResult.error) throw failedRowsResult.error

  const legacyDailyRows = toDailyUsageRowsFromLegacy({
    mediaRows,
    failureRows: (failedRowsResult.data ?? []) as LegacyFailureRow[],
  })

  return {
    days,
    sinceDate,
    source: "legacy_fallback",
    snapshot: summarizeMediaUsageDaily({
      sites,
      dailyRows: legacyDailyRows,
    }),
  }
}
