# Architecture Source of Truth

This file is the single architecture source of truth for this repository.
Agents and contributors should treat it as the current map of how the system is organized.
Updated by: Codex 5.3 (agent) on 2026-04-26.

## Scope

Current scope covers repository governance for architecture knowledge:

- One canonical architecture document (this file).
- ADRs for durable technical decisions.
- A lightweight memory changelog for notable events and outcomes.

## Canonical Product Roles

Use this role vocabulary consistently across architecture docs, ADRs, and plans:

- Platform Owner - Owns platform policy and long-term direction.
- Platform Admin - Has global administrative access across memorial sites.
- Memorial Owner - Primary owner of one memorial site.
- Memorial Admin - Delegated admin for one memorial site.
- Contributor - Can contribute content according to site permissions.
- Visitor - Public read-only viewer.

## Canonical References

- ADR index and process: [docs/adr/README.md](../adr/README.md)
- ADR template: [docs/adr/template.md](../adr/template.md)
- Memory changelog: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
- Agent operating protocol: [AGENTS.md](../../AGENTS.md)

## Current Architecture Snapshot

The repository currently contains:

- Baseline memorial web app cloned from `reference/peter-nelson-memorial` into the repository root (`app/`, `components/`, `lib/`, `middleware.ts`, and supporting config).
- `reference/` retained as source comparison material for clone-and-adapt migration work.
- `docs/architecture/` for architecture source of truth.
- `docs/adr/` for decision records and index.
- `docs/memory/` for notable decision and event memory.

### Request Routing Baseline (Phase 1-2)

- Canonical platform domain is `ourechoes.org`.
- Platform routes are served on `ourechoes.org` and `www.ourechoes.org`.
- Legacy `ourechoes.com` and `www.ourechoes.com` are permanently redirected to canonical `.org`.
- `*.ourechoes.org` is treated as tenant host context when slug passes guard rails.
- Reserved or invalid tenant slugs (for example `www`, `admin`, `api`) are rejected from tenant resolution and redirected to canonical platform host.
- Middleware sets normalized request headers for routing scope and tenant slug to support future tenant database resolution without changing URL structure in this phase.

Related decision: [ADR-0002](../adr/0002-canonical-host-routing-foundation.md)

### Tenancy and Authorization Baseline (Phase 3)

- Tenant model now introduces `sites`, `site_memberships`, and `platform_memberships` as canonical access-control anchors.
- Canonical role mapping is enforced with dedicated enums:
  - Platform tier: `platform_owner`, `platform_admin`
  - Memorial tier: `memorial_owner`, `memorial_admin`, `contributor`
  - Visitor remains behavior-based public read access.
- Tenant-scoped tables carry `site_id` to ensure explicit site boundaries for content and operational records.
- RLS policy posture is deny-by-default with explicit policies per table and explicit role checks by site/platform scope.
- Authorization checks do not depend on mutable `user_metadata`; role checks flow through membership tables and controlled helper functions.
- App-side authorization utilities now provide canonical role mapping and scope-aware checks to support later phases.
- Narrow `SECURITY DEFINER` helpers are used only for policy role predicates; if public-facing views are added later they should prefer `security_invoker`.

Related decision: [ADR-0003](../adr/0003-tenant-role-model-and-rls-foundation.md)

### Template-On-Create and Site-Scoped Admin Starter (Phase 4)

- Platform route `/create` now provisions a new site from a template baseline:
  - pre-auth first step captures memorial-person draft details (starting with remembered name) before signup/sign-in,
  - creates `sites` and initial `site_memberships` (`memorial_owner`),
  - seeds starter records for timeline event types, timeline events, messages, media, and site settings.
- Pre-auth create draft data now survives authentication and repopulates post-auth create setup inputs.
- A request-aware site resolver now binds app behavior to tenant host context first, then query fallback (`?site=<slug>`) for local and platform-surface testing.
- New memorial setup surface `/admin/site-setup` provides direct click-through edit/upload entry points to seeded sections.
- Core public/admin flows now pass site context through route links and query filters where implemented in this phase.
- Platform root scope now defaults to a platform/template-first homepage and no longer implicitly resolves to the `legacy` memorial site.
- Legacy content renders only when a site is explicitly targeted (tenant host or `?site=<slug>` in local testing).
- Email auth callback continuation now uses a stable callback URL with a short-lived post-auth redirect cookie, reducing redirect URL allow-list fragility for non-root paths.

Related decisions: [ADR-0004](../adr/0004-template-create-and-site-scoped-starter.md), [ADR-0010](../adr/0010-pre-auth-create-intake-and-auth-redirect-cookie.md)

### Theme Catalog Scaffolding (Phase 5 Foundation)

- Added initial platform-managed theme catalog schema (`theme_catalog`) and per-site pinned assignment (`site_theme_assignments`).
- Baseline theme seed (`legacy-classic`) and initial assignment provide a non-breaking starting point for future theme migration UX.
- RLS policies for theme tables are role-scoped to platform and memorial management contexts.

Related decision: [ADR-0005](../adr/0005-theme-catalog-scaffolding.md)

### Platform Analytics Foundation (PostHog)

- Added app-wide PostHog provider wiring at root layout so platform and memorial routes share one analytics baseline.
- PostHog initializes only from env (`NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`), with no embedded keys or hosts in code.
- Baseline tracking now captures safe manual `$pageview` events on route changes.
- Structured tracking helper supports consistent event properties with optional site context (`site_slug`, `site_id`) when available.

Related decision: [ADR-0006](../adr/0006-posthog-foundation.md)

### Theme Assignment Runtime and Origin-Story Governance (Phase 5/6 MVP)

- Theme catalog is now consumed in runtime app flows:
  - root layout resolves active site theme context and publishes `data-theme-*` markers,
  - memorial setup now exposes site-scoped theme assignment and pinning controls.
- Theme seeding now supports at least two published catalog entries to make assignment and pinning testable in admin flows.
- Origin-story surfaces now include:
  - homepage module with visibility controls (`off/light/full`),
  - dedicated `/our-story` route for full narrative,
  - lightweight onboarding reference in `/create`.
- Origin-story copy is now CMS/settings-backed via `site_settings` keys and editable through platform-governed admin controls.
- Role boundaries are explicit: Platform Owner/Platform Admin can govern origin-story copy and visibility; memorial-scoped management can assign/pin themes only for their site.

Related decision: [ADR-0007](../adr/0007-theme-runtime-and-origin-story-governance-mvp.md)

### Layout Version Migration and Dignity-First Support Scaffolding (Phase 5/6/7 MVP)

- Added layout/version governance data model:
  - `layout_version_catalog`,
  - `site_layout_version_assignments` (current/previous + pinned),
  - `layout_version_migrations` (migrate/rollback/pin_update audit trail).
- Runtime now resolves per-site layout version alongside theme and publishes `data-layout-version-*` attributes on the root `<body>`.
- Memorial setup now exposes layout version controls:
  - select version,
  - pin or unpin,
  - one-step rollback to previous assigned version.
- Role boundaries are preserved:
  - Platform Owner/Platform Admin can manage all layout versions.
  - Memorial Owner/Memorial Admin can opt into published versions for their site and rollback within site scope.
- Origin-story donation visibility now propagates into non-intrusive support surfaces:
  - footer support prompt,
  - dedicated `/support` page.
- Support prompt governance now includes placement mode control (`off`, `footer_only`, `footer_and_page`) so Platform Owner/Platform Admin can tune surface intensity without code changes.
- Donation UX remains scaffold-only in this phase: messaging and placements are implemented without introducing payment architecture.

Related decision: [ADR-0008](../adr/0008-layout-version-migration-and-support-scaffolding.md)

### Moderation and Media Reporting Baseline (Phase 9/10 Non-Stripe)

- Moderation operations now include clearer platform operator pathways from `/admin/moderation` to account moderation, policy docs, logs, and reporting.
- Platform admin media reporting is now available at `/admin/reporting/media` with date-window controls and per-site/global counts for:
  - photo uploads,
  - video uploads,
  - upload failures (`media_upload_failed` activity events).
- Reporting is currently aggregate-count based to keep retention and payload scope minimal in this slice.
- Root and supporting surfaces continue platform-first behavior unless a memorial site is explicitly targeted.

Related decision: [ADR-0009](../adr/0009-non-stripe-moderation-and-media-reporting-baseline.md)

## Update Protocol

Use the lightest update that preserves context.

### Update this file when

- System boundaries, major modules, or data flow change.
- A new long-lived integration or platform dependency is introduced.
- An accepted ADR changes the architectural baseline.
- Canonical role terminology or permission boundaries change.

### Create an ADR when

- A decision is hard to reverse, high impact, or likely to be questioned later.
- Multiple reasonable options exist and trade-offs matter.
- You are setting or changing team-wide engineering policy.

### Append memory changelog when

- A meaningful decision is accepted, revised, or superseded.
- An incident, rollback, migration, or major implementation outcome occurs.
- Future agents would benefit from a dated one-line memory.

### Cross-link every meaningful change

For architecture-affecting changes:

1. Update this file and mention related ADR IDs.
2. Add or update ADR entries and link back to this file.
3. Add a memory entry with date and links to both.

Use relative links so navigation works in local editors and GitHub.