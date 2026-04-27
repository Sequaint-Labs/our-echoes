# ADR-0021: Memorial publish / unpublish (draft mode)

- Status: Accepted
- Date: 2026-04-27
- Deciders: OurEchoes platform team
- Affected Roles: Memorial Admin, Platform Admin, Platform Owner, Visitor
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

Canonical role vocabulary: `Platform Owner`, `Platform Admin`, `Memorial Admin`, `Contributor`, `Visitor`.

## Context

Memorial Admins want to set up a memorial without exposing half-finished
content to the public. The existing site lifecycle covered platform-driven
suspension and two-phase deletion, but had no admin-controlled "draft"
state for the gentle case where the site simply isn't ready yet.

## Decision

- Add `published_at TIMESTAMPTZ NULL` to `public.sites`. `NULL` means draft;
  any non-null value means published, and the column doubles as the
  first-published timestamp. No separate boolean.
- Extend the lifecycle precedence to `deleted > suspended > unpublished > active`
  in `lib/tenancy/site-resolver.ts` and the `(main)` layout.
- Reuse the existing `public.site_is_publicly_available(uuid)` SECURITY
  DEFINER helper as the central gate by adding `published_at IS NOT NULL`
  to its predicate. All visitor SELECT policies that already gate on the
  helper (media, messages, comments, hearts, timeline_events,
  timeline_event_types, site_settings) automatically inherit the new
  filter. `p3_sites_select` is also tightened to require
  `published_at IS NOT NULL` on the visitor branch.
- New sites created via `app/create/...` insert `published_at = now()` so
  the create flow keeps current behavior. Existing rows are backfilled to
  `COALESCE(created_at, now())` so no live memorial flips to draft.
- For visitors of an unpublished tenant host, `(main)/layout.tsx` renders
  a polite "This memorial is being prepared" placeholder that keeps the
  brand chrome (header + footer) but does NOT leak the deceased's name in
  the body copy. Memorial Admins / Platform Admins / Platform Owners
  continue to see the full site, plus a persistent "Draft mode" banner
  with an inline "Publish now" CTA linking to the toggle.
- Toggle UI lives in `/admin/site-setup` as a "Publish status" card backed
  by a Server Action that wraps the pure-ESM core
  `app/admin/site-setup/publish-state-core.mjs` (`setPublishStateWithDeps`).
  Authorization mirrors the rest of `/admin/site-setup`: caller must be
  Memorial Admin of the target site OR an active Platform Owner / Admin.
- Activity log gains two new actions: `memorial_published` and
  `memorial_unpublished`, each carrying
  `details: { previous_state, new_state, slug }`.

## Consequences

- Pros: Memorial Admins get a low-stakes way to prepare a memorial in
  private; the gating pattern matches the suspended/deleted lifecycle and
  reuses the same RLS helper, so leakage paths stay narrow.
- Trade-off: Resolution path on `lib/tenancy/site-resolver.ts` now selects
  one extra column. A defensive fallback handles pre-Phase-15 databases
  by treating the missing column as "published" so deploys can land
  before `supabase db push`.

## Alternatives Considered

- Boolean `is_published` instead of a timestamp — rejected, the timestamp
  doubles as a useful "first published at" audit field for free.
- Gate on `is_active` — rejected, `is_active` is a directory-listing flag
  with platform-driven semantics, not a self-service draft toggle.

## Links

- Architecture section updated: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- ADR index entry: [docs/adr/README.md](README.md)
- Memory log entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
- Migration: [supabase/migrations/20260427150000_phase15_site_publish_state.sql](../../supabase/migrations/20260427150000_phase15_site_publish_state.sql)
- Pure ESM core: [app/admin/site-setup/publish-state-core.mjs](../../app/admin/site-setup/publish-state-core.mjs)
- Server action: [app/admin/site-setup/publish-state-actions.ts](../../app/admin/site-setup/publish-state-actions.ts)
- Tests: [tests/site-publish-state.test.mjs](../../tests/site-publish-state.test.mjs)
