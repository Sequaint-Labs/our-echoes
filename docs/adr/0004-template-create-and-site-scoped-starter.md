# ADR-0004: Template Create and Site-Scoped Starter Flow

- Status: Accepted
- Date: 2026-04-26
- Deciders: Platform Owner and Platform Admin delegates
- Recorded By: Codex 5.3 (agent)
- Affected Roles: Platform Owner, Platform Admin, Memorial Owner, Memorial Admin, Contributor, Visitor
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

## Context

After Phase 3 tenancy and role foundations, the platform needed an end-to-end creation path that could provision a new memorial site, seed editable starter content, and route administrators directly to section-level edit/upload flows.
The flow also needed to remain testable in local/platform environments before wildcard host testing is fully available.

## Decision

We introduced a Phase 4 starter feature slice:
- Add platform creation route `/create` with server action provisioning.
- On creation, seed a new site with:
  - site membership for creator as `memorial_owner`,
  - starter `site_settings`,
  - starter timeline event types/events,
  - starter message and gallery media rows.
- Add request-aware site resolver utility:
  - tenant host slug (from middleware header) is primary,
  - query fallback (`?site=<slug>`) is used for local and platform-route testing.
- Add `/admin/site-setup` with click-through entry points to upload/edit/admin sections for seeded content.

## Consequences

- Pros: immediate testable path from site creation to first edits/uploads.
- Pros: keeps host-based tenant context compatible with local preview workflows.
- Pros: creates concrete Phase 4 base without redesigning existing memorial UI.
- Trade-off: some legacy pages still retain static memorial wording and will need fuller tenant content rendering in later phases.

## Alternatives Considered

- Delay create flow until full tenant-scoped UI rewrite is complete.
  - Rejected: would block practical validation of tenancy foundations and onboarding.
- Require wildcard host-only resolution with no query fallback.
  - Rejected: slows local preview/testing and makes iteration harder in platform routes.

## Links

- Architecture baseline: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- ADR index: [docs/adr/README.md](README.md)
- Memory log: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
- Create flow: [app/create/page.tsx](../../app/create/page.tsx)
- Site setup surface: [app/admin/site-setup/page.tsx](../../app/admin/site-setup/page.tsx)
