# ADR-0017: Origin Story is a platform-global record (not per-memorial)

- Status: Accepted
- Date: 2026-04-26
- Deciders: Platform Owner, Engineering
- Affected Roles: Platform Owner, Platform Admin
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
- Supersedes (in part): [ADR-0007](0007-theme-runtime-and-origin-story-governance-mvp.md)

## Context

ADR-0007 introduced platform-governed origin-story copy and visibility controls,
but stored the data in `site_settings` keyed by `(site_id, key)`. That made
origin-story copy editable per memorial, and forced `/platform-admin/origin-story`
to ask the operator to "Pick a site" before they could edit the copy. Product
intent is the opposite: origin story is a single piece of mission copy for
`www.ourechoes.org` that explains why the platform exists. It does not belong
on tenant memorial homepages and there is no reason for it to vary per site.

## Decision

- Add a new global key/value table `public.platform_settings`
  (`key text primary key, value jsonb, description text, updated_at timestamptz, updated_by uuid references auth.users(id)`).
  RLS: public reads (origin story is public copy), writes restricted to
  active Platform Owner / Platform Admin via `platform_memberships`.
- Move the nine origin-story keys (visibilities, support prompt mode, titles,
  excerpt, body, light reference) out of `site_settings` and into
  `platform_settings`. The migration deletes the per-site rows; no automatic
  data migration is performed because no canonical "platform" site is
  identifiable by convention.
- New pure ESM helper `lib/platform-settings/origin-story.mjs` exposes
  `getOriginStorySettingsWithDeps` and `saveOriginStorySettingsWithDeps`
  (dependency-injected for `node:test`); `lib/platform-settings/origin-story.ts`
  is the server-only shim that wires in the admin Supabase client.
- Server actions move from `app/admin/actions/origin-story.ts` to
  `app/platform-admin/origin-story/actions.ts` (with a sibling
  `actions-state.ts` for the action-state type). `revalidatePath` is called for
  `/`, `/our-story`, `/support`, and `/platform-admin/origin-story`.
- The platform-admin page drops the "Pick a site" picker entirely and renders
  the editor directly. Visibility controls (`off`/`light`/`full`) are kept as
  global toggles.
- Homepage rendering: `app/(main)/page.tsx` continues to render
  `OriginStoryModule` only in the canonical branch (no resolved tenant site).
  The footer and `/support` and `/our-story` pages also read from the new
  global getter. Tenant memorial homepages do not render the origin-story
  module.
- Activity action `platform_origin_story_updated` is added to
  `lib/activity-log.ts` and emitted on each save.

## Consequences

- Pros:
  - Single source of truth for mission copy; no risk of drift across memorials.
  - `/platform-admin/origin-story` is one-click editable; no "Pick a site"
    detour.
  - Future platform-global settings (legal copy, marketing toggles) get a
    natural home in `platform_settings` without needing a sentinel site row.
- Trade-offs:
  - One-time loss of any previously-saved per-site origin-story copy (the
    migration deletes those rows). Platform Owner / Platform Admin must
    re-enter copy after deployment; defaults render until they do.
  - `lib/origin-story/content.ts` is preserved as a thin re-export of types
    and defaults so existing imports keep compiling, but new code should
    import from `@/lib/platform-settings/origin-story` directly.

## Alternatives Considered

- (B) Store origin-story copy on a reserved "platform/canonical" `sites` row.
  Rejected — there is no such convention today and overloading `sites` with a
  non-memorial sentinel row would muddle every site-scoped query.
- Keep origin story per-site and just hide the picker from the UI. Rejected —
  the data model would still be wrong, and tenant homepages would still expose
  per-site origin-story knobs through other code paths.

## Links

- Migration: [supabase/migrations/20260426230000_platform_settings_origin_story.sql](../../supabase/migrations/20260426230000_platform_settings_origin_story.sql)
- Helper (pure ESM): [lib/platform-settings/origin-story.mjs](../../lib/platform-settings/origin-story.mjs)
- Helper (TS shim): [lib/platform-settings/origin-story.ts](../../lib/platform-settings/origin-story.ts)
- Server action: [app/platform-admin/origin-story/actions.ts](../../app/platform-admin/origin-story/actions.ts)
- Editor: [components/admin/origin-story-editor.tsx](../../components/admin/origin-story-editor.tsx)
- Tests: [tests/platform-origin-story.test.mjs](../../tests/platform-origin-story.test.mjs)
- ADR index entry: [docs/adr/README.md](README.md)
- Memory log entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
