// Canonical list of site-scoped tables that must be removed (or are
// removed via ON DELETE CASCADE) when a site is hard-purged. Used by
// site-lifecycle tests to assert nothing is forgotten when new tables
// add a `site_id` column.
//
// Every table here either has a foreign key to public.sites(id) with
// ON DELETE CASCADE, or is otherwise erased by the cascade chain. The
// test in tests/site-lifecycle.test.mjs asserts the full set is named.

export const SITE_SCOPED_TABLES = Object.freeze([
  // Phase 3 tenancy + content
  "site_memberships",
  "media",
  "messages",
  "comments",
  "timeline_events",
  "timeline_event_types",
  "site_analytics",
  "hearts",
  "activity_logs",
  "email_logs",
  "site_settings",
  // Phase 5 themes + layout
  "site_theme_assignments",
  "site_layout_version_assignments",
  "layout_version_migrations",
  // Phase 10 reporting
  "media_usage_daily",
  // ECHO-20 custom domains
  "site_domains",
  // ECHO-46 notification digests
  "notification_digest_queue",
])

// Tables exported for memorial-owner data export. Keep in sync with
// SITE_SCOPED_TABLES above; activity_logs and email_logs are
// intentionally excluded from the export by default since they can
// contain other users' email addresses and ip data.
export const SITE_EXPORT_TABLES = Object.freeze([
  "media",
  "messages",
  "comments",
  "timeline_events",
  "timeline_event_types",
  "hearts",
  "site_settings",
  "site_memberships",
  "site_theme_assignments",
  "site_layout_version_assignments",
])

// Storage buckets that contain site-scoped objects. The application
// layer enumerates `media.file_url` + `media.thumbnail_url` for the
// purged site and removes those storage objects via the service-role
// client; the bucket itself is shared and never deleted.
export const SITE_STORAGE_BUCKETS = Object.freeze([
  "memorial-media",
  "memorial-family-media",
])

// Default grace period (in milliseconds) between memorial-owner soft
// delete and the scheduled hard purge.
export const SITE_DELETION_GRACE_MS = 7 * 24 * 60 * 60 * 1000

export function computeScheduledPurgeAt(now = new Date()) {
  return new Date(now.getTime() + SITE_DELETION_GRACE_MS)
}
