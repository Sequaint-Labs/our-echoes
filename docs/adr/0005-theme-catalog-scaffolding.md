# ADR-0005: Theme Catalog Scaffolding

- Status: Accepted
- Date: 2026-04-26
- Deciders: Platform Owner and Platform Admin delegates
- Recorded By: Codex 5.3 (agent)
- Affected Roles: Platform Owner, Platform Admin, Memorial Owner, Memorial Admin, Contributor, Visitor
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

## Context

Phase 5 requires platform-governed themes with per-site assignment and future migration controls.
To keep current work incremental, we need a minimal schema scaffold that does not alter rendering yet but enables future assignment/pinning workflows.

## Decision

We added a Phase 5 foundation migration that introduces:
- `theme_catalog` for platform-managed themes.
- `site_theme_assignments` for current theme assignment and pinning per site.
- Seed theme `legacy-classic` and default assignment for existing sites.
- RLS policies scoped to canonical platform/memorial management roles.

## Consequences

- Pros: establishes durable schema for theme governance without immediate UI disruption.
- Pros: allows next slice to build assignment/admin UX on stable tables.
- Trade-off: rendering pipeline still uses legacy styling until future phase wiring.

## Alternatives Considered

- Wait to add schema until full theme UI is built.
  - Rejected: delays integration sequencing and data-model validation.
- Store theme assignment only in `site_settings`.
  - Rejected: weak relational integrity and harder governance evolution.

## Links

- Architecture baseline: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- ADR index: [docs/adr/README.md](README.md)
- Memory log: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
- Migration: [scripts/016_theme_catalog_foundation.sql](../../scripts/016_theme_catalog_foundation.sql)
