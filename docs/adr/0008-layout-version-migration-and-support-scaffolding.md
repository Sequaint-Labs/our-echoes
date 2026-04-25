# ADR-0008: Layout Version Migration and Support Scaffolding MVP

- Status: Accepted
- Date: 2026-04-26
- Deciders: Platform Owner and Platform Admin delegates
- Recorded By: Codex 5.3 (agent)
- Affected Roles: Platform Owner, Platform Admin, Memorial Owner, Memorial Admin, Contributor, Visitor
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

## Context

Phase 5 still required layout/version governance beyond theme assignment, including site opt-in migration and rollback.
Phase 6/7 also needed donation-support touchpoints that remain dignity-first, non-intrusive, and linked to mission visibility controls without implementing payment infrastructure yet.

## Decision

We introduced an MVP for layout migration governance and support UX scaffolding:
- Add layout governance schema with catalog, per-site assignment state, and migration audit records.
- Resolve layout version at runtime and expose it via root layout data attributes.
- Add memorial setup controls for:
  - selecting layout version,
  - pinning/unpinning migration state,
  - one-step rollback to previous assigned version.
- Keep role gates strict:
  - Platform Owner/Platform Admin can manage all layout versions.
  - Memorial Owner/Memorial Admin can manage assignment and rollback for their own site.
- Propagate origin-story donation visibility into support surfaces (footer prompt and `/support` page).
- Keep support UX scaffold-only in this phase: no payment processing or donation backend architecture is introduced.

## Consequences

- Pros: Phase 5 now has concrete opt-in migration and rollback behavior with auditable transitions.
- Pros: Layout version state is available at runtime for future visual variation or feature-flagged presentation.
- Pros: Donation-support copy and placements now exist in a respectful, optional form aligned with no-ads and dignity-first constraints.
- Trade-off: rollback is currently one-step (current -> previous) rather than multi-step history replay.
- Trade-off: support flow intentionally excludes payment intents/webhooks until Phase 8 architecture.

## Alternatives Considered

- Defer layout rollback until a full migration preview system exists.
  - Rejected: would leave Phase 5 without an actionable rollback path.
- Restrict layout assignment to platform-only operators.
  - Rejected: conflicts with memorial-level autonomy goals for site presentation decisions.
- Add donation checkout endpoints now.
  - Rejected: overreaches current phase and risks mixing UX scaffolding with incomplete payment architecture.

## Links

- Architecture baseline: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- ADR index: [docs/adr/README.md](README.md)
- Memory log: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
- Layout migration SQL: [scripts/017_layout_version_governance_foundation.sql](../../scripts/017_layout_version_governance_foundation.sql)
- Layout action controls: [app/admin/actions/layout-version.ts](../../app/admin/actions/layout-version.ts)
- Layout runtime resolver: [lib/layouts/layout-version-catalog.ts](../../lib/layouts/layout-version-catalog.ts)
- Support surface: [app/(main)/support/page.tsx](../../app/(main)/support/page.tsx)
