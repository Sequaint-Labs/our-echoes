import test from "node:test"
import assert from "node:assert/strict"
import {
  formatBytes,
  inferFailureReasonCode,
  normalizeDateRangeDays,
  normalizeFailureReasonCode,
  summarizeMediaUsage,
  summarizeMediaUsageDaily,
} from "../lib/reporting/media-usage.mjs"

test("normalizeDateRangeDays clamps and defaults values", () => {
  assert.equal(normalizeDateRangeDays("7"), 7)
  assert.equal(normalizeDateRangeDays("0"), 30)
  assert.equal(normalizeDateRangeDays("-2"), 30)
  assert.equal(normalizeDateRangeDays("999"), 365)
  assert.equal(normalizeDateRangeDays("abc"), 30)
})

test("summarizeMediaUsage groups uploads and failures by site", () => {
  const summary = summarizeMediaUsage({
    sites: [
      { id: "site-1", slug: "alpha", name: "Alpha Memorial" },
      { id: "site-2", slug: "beta", name: "Beta Memorial" },
    ],
    mediaRows: [
      { site_id: "site-1", media_type: "photo" },
      { site_id: "site-1", media_type: "video" },
      { site_id: "site-1", media_type: "video" },
      { site_id: "site-2", media_type: "photo" },
      { site_id: null, media_type: "photo" },
    ],
    failureRows: [
      { site_id: "site-1" },
      { site_id: "site-2" },
      { site_id: "site-2" },
      { site_id: null },
    ],
  })

  assert.equal(summary.rows.length, 2)
  assert.deepEqual(summary.rows[0], {
    siteId: "site-1",
    siteSlug: "alpha",
    siteName: "Alpha Memorial",
    photoUploads: 1,
    videoUploads: 2,
    failedUploads: 1,
    totalUploads: 3,
  })
  assert.deepEqual(summary.rows[1], {
    siteId: "site-2",
    siteSlug: "beta",
    siteName: "Beta Memorial",
    photoUploads: 1,
    videoUploads: 0,
    failedUploads: 2,
    totalUploads: 1,
  })
  assert.deepEqual(summary.totals, {
    photoUploads: 2,
    videoUploads: 2,
    totalUploads: 4,
    failedUploads: 3,
  })
})

test("summarizeMediaUsageDaily aggregates storage, trends, and reason counts", () => {
  const summary = summarizeMediaUsageDaily({
    sites: [
      { id: "site-1", slug: "alpha", name: "Alpha Memorial" },
      { id: "site-2", slug: "beta", name: "Beta Memorial" },
    ],
    dailyRows: [
      {
        site_id: "site-1",
        usage_date: "2026-04-25",
        photo_upload_count: 2,
        video_upload_count: 1,
        upload_failure_count: 1,
        storage_bytes: 5_000_000,
        upload_failure_reason_counts: { file_too_large: 1 },
      },
      {
        site_id: "site-2",
        usage_date: "2026-04-25",
        photo_upload_count: 1,
        video_upload_count: 0,
        upload_failure_count: 2,
        storage_bytes: 2_000_000,
        upload_failure_reason_counts: { invalid_media_type: 2 },
      },
      {
        site_id: "site-1",
        usage_date: "2026-04-26",
        photo_upload_count: 0,
        video_upload_count: 2,
        upload_failure_count: 1,
        storage_bytes: 8_000_000,
        upload_failure_reason_counts: { network_error: 1 },
      },
    ],
  })

  assert.equal(summary.rows.length, 2)
  assert.equal(summary.rows[0].siteId, "site-1")
  assert.equal(summary.rows[0].totalUploads, 5)
  assert.equal(summary.rows[0].storageBytes, 13_000_000)
  assert.equal(summary.rows[0].failedUploads, 2)
  assert.deepEqual(summary.rows[0].failureReasons, {
    file_too_large: 1,
    network_error: 1,
  })

  assert.deepEqual(summary.totals, {
    photoUploads: 3,
    videoUploads: 3,
    totalUploads: 6,
    failedUploads: 4,
    storageBytes: 15_000_000,
    failureReasons: {
      file_too_large: 1,
      invalid_media_type: 2,
      network_error: 1,
    },
  })

  assert.deepEqual(summary.trends, [
    {
      usageDate: "2026-04-25",
      photoUploads: 3,
      videoUploads: 1,
      failedUploads: 3,
      storageBytes: 7_000_000,
      totalUploads: 4,
    },
    {
      usageDate: "2026-04-26",
      photoUploads: 0,
      videoUploads: 2,
      failedUploads: 1,
      storageBytes: 8_000_000,
      totalUploads: 2,
    },
  ])
})

test("failure reason normalization and inference are privacy-safe and bounded", () => {
  assert.equal(normalizeFailureReasonCode(" Too Large / MIME "), "too_large_mime")
  assert.equal(normalizeFailureReasonCode(""), "unknown")
  assert.equal(inferFailureReasonCode("File is too large for upload"), "file_too_large")
  assert.equal(inferFailureReasonCode("permission denied by row-level security"), "authorization_denied")
  assert.equal(inferFailureReasonCode("unexpected random issue"), "unknown")
})

test("formatBytes renders stable human-readable values", () => {
  assert.equal(formatBytes(0), "0 B")
  assert.equal(formatBytes(999), "999 B")
  assert.equal(formatBytes(2048), "2.0 KB")
  assert.equal(formatBytes(5 * 1024 * 1024), "5.0 MB")
})
