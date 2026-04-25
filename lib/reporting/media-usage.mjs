/**
 * @typedef {{ id: string, slug: string, name: string }} SiteRow
 * @typedef {{ site_id: string | null, media_type: "photo" | "video" }} MediaRow
 * @typedef {{ site_id: string | null }} FailureRow
 * @typedef {{
 *   site_id: string | null
 *   usage_date?: string | null
 *   photo_upload_count?: number | null
 *   video_upload_count?: number | null
 *   upload_failure_count?: number | null
 *   storage_bytes?: number | null
 *   upload_failure_reason_counts?: Record<string, number> | null
 * }} DailyUsageRow
 */

/**
 * @param {unknown} value
 * @param {number} [fallback]
 * @returns {number}
 */
export function normalizeDateRangeDays(value, fallback = 30) {
  const parsed = Number.parseInt(String(value ?? ""), 10)
  if (!Number.isFinite(parsed)) return fallback
  if (parsed <= 0) return fallback
  return Math.min(parsed, 365)
}

/**
 * @param {{sites: SiteRow[], mediaRows: MediaRow[], failureRows: FailureRow[]}} input
 */
export function summarizeMediaUsage(input) {
  const { sites, mediaRows, failureRows } = input
  const bySite = new Map(
    sites.map((site) => [
      site.id,
      {
        siteId: site.id,
        siteSlug: site.slug,
        siteName: site.name,
        photoUploads: 0,
        videoUploads: 0,
        failedUploads: 0,
      },
    ]),
  )

  for (const row of mediaRows) {
    if (!row.site_id) continue
    const bucket = bySite.get(row.site_id)
    if (!bucket) continue
    if (row.media_type === "video") bucket.videoUploads += 1
    else bucket.photoUploads += 1
  }

  for (const row of failureRows) {
    if (!row.site_id) continue
    const bucket = bySite.get(row.site_id)
    if (!bucket) continue
    bucket.failedUploads += 1
  }

  const rows = Array.from(bySite.values())
    .map((entry) => ({
      ...entry,
      totalUploads: entry.photoUploads + entry.videoUploads,
    }))
    .sort((a, b) => {
      if (b.totalUploads !== a.totalUploads) return b.totalUploads - a.totalUploads
      return a.siteName.localeCompare(b.siteName)
    })

  const totals = rows.reduce(
    (acc, row) => {
      acc.photoUploads += row.photoUploads
      acc.videoUploads += row.videoUploads
      acc.totalUploads += row.totalUploads
      acc.failedUploads += row.failedUploads
      return acc
    },
    { photoUploads: 0, videoUploads: 0, totalUploads: 0, failedUploads: 0 },
  )

  return { rows, totals }
}

/**
 * @param {unknown} value
 * @returns {number}
 */
function toNonNegativeInt(value) {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return 0
  return Math.floor(parsed)
}

/**
 * @param {unknown} value
 * @returns {number}
 */
function toNonNegativeBytes(value) {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return 0
  return Math.floor(parsed)
}

/**
 * @param {unknown} value
 * @returns {Record<string, number>}
 */
function normalizeReasonCounts(value) {
  if (!value || typeof value !== "object") return {}
  return Object.entries(value).reduce((acc, [key, count]) => {
    const reason = normalizeFailureReasonCode(key)
    acc[reason] = (acc[reason] || 0) + toNonNegativeInt(count)
    return acc
  }, /** @type {Record<string, number>} */ ({}))
}

/**
 * @param {Record<string, number>} target
 * @param {Record<string, number>} source
 */
function mergeReasonCounts(target, source) {
  for (const [reason, count] of Object.entries(source)) {
    target[reason] = (target[reason] || 0) + toNonNegativeInt(count)
  }
}

/**
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeFailureReasonCode(value) {
  if (typeof value !== "string") return "unknown"
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
  if (!cleaned) return "unknown"
  return cleaned.slice(0, 64)
}

/**
 * @param {unknown} value
 * @returns {string}
 */
export function inferFailureReasonCode(value) {
  if (typeof value !== "string") return "unknown"
  const message = value.toLowerCase()
  if (message.includes("too large") || message.includes("file size")) return "file_too_large"
  if (message.includes("valid image or video") || message.includes("mime")) return "invalid_media_type"
  if (message.includes("site context")) return "missing_site_context"
  if (message.includes("row-level security") || message.includes("permission denied")) return "authorization_denied"
  if (message.includes("network")) return "network_error"
  if (message.includes("storage") || message.includes("upload")) return "storage_upload_error"
  if (message.includes("insert") || message.includes("constraint")) return "database_insert_error"
  return "unknown"
}

/**
 * @param {unknown} bytes
 * @returns {string}
 */
export function formatBytes(bytes) {
  const safeBytes = toNonNegativeBytes(bytes)
  if (safeBytes === 0) return "0 B"
  if (safeBytes < 1024) return `${safeBytes} B`
  if (safeBytes < 1024 ** 2) return `${(safeBytes / 1024).toFixed(1)} KB`
  if (safeBytes < 1024 ** 3) return `${(safeBytes / 1024 ** 2).toFixed(1)} MB`
  return `${(safeBytes / 1024 ** 3).toFixed(2)} GB`
}

/**
 * @param {{ sites: SiteRow[], dailyRows: DailyUsageRow[] }} input
 */
export function summarizeMediaUsageDaily(input) {
  const { sites, dailyRows } = input

  const bySite = new Map(
    sites.map((site) => [
      site.id,
      {
        siteId: site.id,
        siteSlug: site.slug,
        siteName: site.name,
        photoUploads: 0,
        videoUploads: 0,
        failedUploads: 0,
        storageBytes: 0,
        failureReasons: /** @type {Record<string, number>} */ ({}),
      },
    ]),
  )

  const trendByDate = new Map()
  const totalsByReason = /** @type {Record<string, number>} */ ({})

  for (const row of dailyRows) {
    if (!row.site_id) continue
    const bucket = bySite.get(row.site_id)
    if (!bucket) continue

    const photoUploads = toNonNegativeInt(row.photo_upload_count)
    const videoUploads = toNonNegativeInt(row.video_upload_count)
    const failedUploads = toNonNegativeInt(row.upload_failure_count)
    const storageBytes = toNonNegativeBytes(row.storage_bytes)
    const reasonCounts = normalizeReasonCounts(row.upload_failure_reason_counts)

    bucket.photoUploads += photoUploads
    bucket.videoUploads += videoUploads
    bucket.failedUploads += failedUploads
    bucket.storageBytes += storageBytes
    mergeReasonCounts(bucket.failureReasons, reasonCounts)
    mergeReasonCounts(totalsByReason, reasonCounts)

    if (!row.usage_date) continue
    const trendKey = row.usage_date
    const trendEntry = trendByDate.get(trendKey) ?? {
      usageDate: trendKey,
      photoUploads: 0,
      videoUploads: 0,
      failedUploads: 0,
      storageBytes: 0,
      totalUploads: 0,
    }
    trendEntry.photoUploads += photoUploads
    trendEntry.videoUploads += videoUploads
    trendEntry.failedUploads += failedUploads
    trendEntry.storageBytes += storageBytes
    trendEntry.totalUploads += photoUploads + videoUploads
    trendByDate.set(trendKey, trendEntry)
  }

  const rows = Array.from(bySite.values())
    .map((entry) => ({
      ...entry,
      totalUploads: entry.photoUploads + entry.videoUploads,
    }))
    .sort((a, b) => {
      if (b.totalUploads !== a.totalUploads) return b.totalUploads - a.totalUploads
      if (b.storageBytes !== a.storageBytes) return b.storageBytes - a.storageBytes
      return a.siteName.localeCompare(b.siteName)
    })

  const totals = rows.reduce(
    (acc, row) => {
      acc.photoUploads += row.photoUploads
      acc.videoUploads += row.videoUploads
      acc.totalUploads += row.totalUploads
      acc.failedUploads += row.failedUploads
      acc.storageBytes += row.storageBytes
      return acc
    },
    {
      photoUploads: 0,
      videoUploads: 0,
      totalUploads: 0,
      failedUploads: 0,
      storageBytes: 0,
      failureReasons: totalsByReason,
    },
  )

  const trends = Array.from(trendByDate.values()).sort((a, b) => a.usageDate.localeCompare(b.usageDate))

  const topOutliers = {
    byUploadVolume: [...rows].sort((a, b) => b.totalUploads - a.totalUploads).slice(0, 5),
    byStorageBytes: [...rows].sort((a, b) => b.storageBytes - a.storageBytes).slice(0, 5),
    byFailedUploads: [...rows].sort((a, b) => b.failedUploads - a.failedUploads).slice(0, 5),
  }

  return {
    rows,
    totals,
    trends,
    topOutliers,
  }
}
