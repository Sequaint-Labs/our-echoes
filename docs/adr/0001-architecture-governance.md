# ADR-0001: Architecture Governance and Memory Protocol

- Status: Accepted
- Date: 2026-04-25
- Deciders: Platform Owner and Platform Admin delegates
- Affected Roles: Platform Owner, Platform Admin, Memorial Owner, Memorial Admin, Contributor, Visitor
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

## Context

Agents and contributors need a lightweight way to keep architectural context and decisions consistent across sessions.
Without a standard process, decisions become scattered and repeated.

## Decision

We will adopt a lightweight documentation governance model:

- Keep one architecture source-of-truth in `../architecture/ARCHITECTURE.md`.
- Record durable, architecture-impacting decisions as numbered ADRs in this directory.
- Keep a short dated operational memory in `../memory/CHANGELOG.md` for notable decisions and outcomes.
- Require agents to follow read-before-change and update-after-change rules in `../../AGENTS.md`.
- Standardize role terminology to the canonical role list across architecture docs, ADRs, and plans.

## Consequences

- Pros: continuity across agent sessions, clearer rationale, easier onboarding.
- Pros: low maintenance overhead due to concise templates and update triggers.
- Pros: fewer authorization ambiguities because role terms are consistent across documents.
- Trade-off: contributors must spend a small amount of time maintaining docs during meaningful changes.

## Alternatives Considered

- Use only commit history for architectural rationale.
  - Rejected: rationale is fragmented and hard to discover quickly.
- Keep architecture notes in multiple feature files without a single source of truth.
  - Rejected: increases drift and conflicting interpretations.

## Links

- Architecture baseline: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- ADR index: [docs/adr/README.md](README.md)
- Memory log: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)