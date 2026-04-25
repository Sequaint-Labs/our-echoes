# ADR-0007: Theme Runtime and Origin-Story Governance MVP

- Status: Accepted
- Date: 2026-04-26
- Deciders: Platform Owner and Platform Admin delegates
- Recorded By: Codex 5.3 (agent)
- Affected Roles: Platform Owner, Platform Admin, Memorial Owner, Memorial Admin, Contributor, Visitor
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

## Context

Phase 5 had schema scaffolding for themes but lacked runtime usage and admin assignment flow.
Phase 6 required visible mission surfaces and content governance controls without hardcoding copy in code.
The next slice needed incremental value that is testable while preserving strict tenant scoping and role boundaries.

## Decision

We implemented a combined Phase 5/6 MVP with these boundaries:
- Add theme runtime resolution and site-level assignment/pinning controls in memorial setup flows.
- Keep theme assignment site-scoped and role-gated:
  - Platform Owner/Platform Admin can assign any theme.
  - Memorial Owner/Memorial Admin can assign published themes for their site.
- Add origin-story surfaces in product flows:
  - homepage module,
  - dedicated `/our-story` page,
  - lightweight create-flow reference.
- Store origin-story content and visibility controls in `site_settings` keys with per-surface visibility (`off`, `light`, `full`).
- Restrict origin-story governance actions to Platform Owner/Platform Admin.

## Consequences

- Pros: Phase 5 theme assignment is now visible and testable from app flows, not only database schema.
- Pros: Phase 6 mission/origin narrative is now user-facing and configurable without code edits.
- Pros: Governance controls are role-scoped and preserve tenant boundaries.
- Trade-off: layout-version migration and rollback UX is still pending follow-on work in Phase 5.
- Trade-off: origin-story controls currently use `site_settings` as the CMS substrate; dedicated platform content tables can be introduced later if needed.

## Alternatives Considered

- Delay origin-story governance until a dedicated CMS subsystem exists.
  - Rejected: delays required mission/origin surfacing and platform-governed copy updates.
- Restrict theme assignment to platform-only roles.
  - Rejected: reduces Memorial Owner/Memorial Admin autonomy for site-level design choices.
- Hardcode origin-story copy in page components.
  - Rejected: does not meet governance requirement for no-code copy updates.

## Links

- Architecture baseline: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- ADR index: [docs/adr/README.md](README.md)
- Memory log: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
- Theme runtime helper: [lib/themes/theme-catalog.ts](../../lib/themes/theme-catalog.ts)
- Theme assignment action: [app/admin/actions/theme-assignment.ts](../../app/admin/actions/theme-assignment.ts)
- Origin-story content helper: [lib/origin-story/content.ts](../../lib/origin-story/content.ts)
- Origin-story admin action: [app/admin/actions/origin-story.ts](../../app/admin/actions/origin-story.ts)
