# ADR-0024: Visitor behavior-only model and profile name split

- Status: Accepted
- Date: 2026-04-28
- Deciders: Platform Owner
- Affected Roles: Platform Owner, Platform Admin, Memorial Admin, Contributor, Visitor
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

Canonical role vocabulary: `Platform Owner`, `Platform Admin`, `Memorial Admin`, `Contributor`, `Visitor`.

## Context

Two related identity-model refinements were required to reduce operator confusion and improve personalization:

1. `Visitor` was being treated as if it were a manageable membership role in some UI paths, even though it is intended to be unauthenticated/public behavior.
2. Profiles stored only `full_name`, which limited structured greetings and clean first/last name editing flows.

## Decision

- Treat `Visitor` strictly as behavior-based access (public unauthenticated viewer), not a stored membership role or admin-manageable option.
- Ensure authenticated users who contribute content without an existing site membership are auto-added as `Contributor` via `ensureContributorMembership`.
- Split profile identity storage into `first_name` and `last_name`, while keeping `full_name` as a compatibility/derived field for existing consumers.
- Update auth/admin forms and display helpers to prefer first/last name fields, with fallback-safe rendering for legacy data.

## Consequences

- Pros:
  - Role vocabulary is clearer and aligns with governance docs: fewer admin UX ambiguities.
  - Contributor membership state is explicit after first write, improving moderation and site-member views.
  - First-name-aware experiences (emails, greetings) become straightforward without brittle parsing.
- Trade-offs:
  - Migration and compatibility logic are required while legacy `full_name` callers are phased over.
  - Additional guardrails are needed to avoid reintroducing `Visitor` as a mutable role in future UI.

## Alternatives Considered

- Keep `full_name` as the only profile field and parse first names opportunistically.
  - Rejected: low reliability and locale-sensitive parsing issues.
- Keep `Visitor` in role selectors as a pseudo-role.
  - Rejected: conflates public access behavior with stored authorization roles.
- Require manual admin assignment for first-time contributors.
  - Rejected: adds friction and leaves contributor-generated content disconnected from membership tooling.

## Links

- Architecture section updated: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- ADR index entry: [docs/adr/README.md](README.md)
- Memory log entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
