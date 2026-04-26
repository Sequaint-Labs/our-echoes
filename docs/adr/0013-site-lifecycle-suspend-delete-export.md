# ADR-0013: Site lifecycle - suspend, soft-delete, hard-purge, and owner-initiated export

- Status: Accepted
- Date: 2026-04-26
- Deciders: Platform Owner, agent (Codex 5.3)
- Affected Roles: Platform Owner, Platform Admin, Memorial Owner, Memorial Admin, Contributor, Visitor
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

## Context

OurEchoes.org needed durable controls for taking memorial sites offline, permanently deleting them,
and letting Memorial Owners walk away with all of their data. We had only `sites.is_active`, which is
already overloaded for "active in directory listings" semantics. Memorial Owners had no self-service
escape hatch; Platform Admins had no audited path to suspend a site for ToS or moderation reasons.
We also needed to enumerate the cascade scope so a hard delete cannot leave orphaned rows or storage.

## Decision

1. Add dedicated lifecycle columns on `public.sites`:
   - `suspended_at`, `suspension_reason`, `suspended_by` for Platform-initiated suspension.
   - `deleted_at`, `scheduled_purge_at`, `deletion_requested_by` for the two-phase delete.
   - `is_active` is retained for directory-listing semantics; suspended/deleted state is independent.
2. Two-phase delete:
   - Phase 1: Soft delete sets `deleted_at` + `scheduled_purge_at`. Memorial-Owner default grace is 7
     days. Platform Admins can override the grace down to 0 (hard purge available immediately) or up to
     90 days. The site is hidden immediately.
   - Phase 2: Hard purge deletes the `sites` row. `ON DELETE CASCADE` foreign keys remove every
     site-scoped table row (catalog in `lib/site-lifecycle/cascade.mjs`). Storage objects in
     `memorial-media` are removed by the application using the service-role admin client before the
     row is deleted. There is no cron yet; Platform Admins can press "Purge now" once the row is
     soft-deleted. The cron is a tracked follow-up.
3. Visibility is enforced at the database boundary. A new `public.site_is_publicly_available(uuid)`
   helper centralizes the rule (`is_active && !suspended_at && !deleted_at`). RLS for `sites`,
   `media`, `messages`, `comments`, `timeline_events`, `timeline_event_types`, `site_settings`, and
   `hearts` now gates visitor reads on this helper. Visitor INSERTs to `site_analytics` and
   `feedback` are blocked when the site is unavailable. Members and Platform Admins keep access via
   role-based branches.
4. The `(main)` route layout renders a polite "memorial unavailable" page for suspended sites and
   triggers `notFound()` for deleted sites when the viewer is not a Platform Admin or member.
5. Authorization matrix:
   - Suspend / Reinstate: Platform Owner, Platform Admin only. Not exposed to Memorial Owners.
   - Soft delete (with grace): Platform Owner, Platform Admin (any site); Memorial Owner (their own
     site).
   - Cancel deletion (during grace): Platform Owner, Platform Admin (any site); Memorial Owner (their
     own site).
   - Hard purge: Platform Owner, Platform Admin only.
   - Export: Memorial Owner, Memorial Admin (their own site); Platform Owner, Platform Admin (any
     site). Contributors cannot export.
6. Audit trail: every action emits a row in `activity_logs` with one of `site_suspended`,
   `site_reinstated`, `site_soft_deleted`, `site_reinstated_from_delete`, `site_deletion_requested`,
   `site_deletion_canceled`, `site_data_exported`, `site_hard_purged`. `activity_logs.site_id` was
   relaxed to nullable so the `site_hard_purged` row survives the cascade. All other entries carry
   `site_id` so they are tied to the memorial in admin views.
7. Export format: a zip with `manifest.json`, NDJSON files per table under `tables/`, and original
   media files under `media/`. The set of exported tables is intentionally narrower than the cascade
   set: activity logs, email logs, analytics, and feedback are excluded because they can carry other
   users' email/IP data. There is a 5 GiB sanity cap; oversized exports return a clear error and
   require platform-support intervention.

## Consequences

- Pros: a single canonical place for "is this site visible right now?" enforced at RLS; full audit
  trail; Memorial Owners can leave with their data; Platform Admins can take a site down for
  moderation without destroying it; cascade scope is enumerated and unit-tested.
- Trade-off: storage object cleanup is application-side rather than database-driven. We document the
  cleanup contract in `app/platform-admin/sites/site-lifecycle.mjs` and unit-test it. A future
  follow-up ADR may move storage to a foreign data wrapper or background queue.
- Trade-off: no cron yet for automated hard-purge once the grace period expires. Platform Admins must
  press "Purge now" today. Tracked as a follow-up; until it lands, soft-deleted sites stay hidden but
  occupy storage indefinitely.
- Trade-off: exports build the zip in memory before uploading. Memorials larger than the 5 GiB cap
  fail loudly. Streaming directly to storage is a future optimization.

## Alternatives Considered

- Reuse `is_active=false` for suspension. Rejected: it conflates "owner archived" with
  "platform-suspended" and breaks directory listing semantics.
- Single-phase hard delete from the UI. Rejected: too easy to footgun and there is no realistic
  recovery path. The 7-day grace + cancel button is the safety rail.
- Store storage objects in DB rows for cascade cleanup. Rejected: doubles storage, and Supabase
  Storage already has clean paths we can derive from `media.file_url`.
- Stream zip directly to client. Rejected for v1: Server Actions cannot stream a download URL today;
  uploading to a private export bucket and returning a signed URL is simpler and works on Vercel.

## Links

- Architecture section updated: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- ADR index entry: [docs/adr/README.md](README.md)
- Memory log entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
- Migration: [supabase/migrations/20260426150000_phase12_site_lifecycle.sql](../../supabase/migrations/20260426150000_phase12_site_lifecycle.sql)
- Cascade catalog: [lib/site-lifecycle/cascade.mjs](../../lib/site-lifecycle/cascade.mjs)
- Platform-side core: [app/platform-admin/sites/site-lifecycle.mjs](../../app/platform-admin/sites/site-lifecycle.mjs)
- Memorial-side core: [app/admin/danger-zone/site-self-service.mjs](../../app/admin/danger-zone/site-self-service.mjs)
- Tests: [tests/site-lifecycle.test.mjs](../../tests/site-lifecycle.test.mjs)
