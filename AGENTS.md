# Agent Operating Guide

This repository uses a lightweight architecture memory system.
Before and after meaningful changes, agents must read and maintain the docs below.

## Canonical Docs

- Architecture source of truth: [docs/architecture/ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md)
- ADR index and process: [docs/adr/README.md](docs/adr/README.md)
- ADR template: [docs/adr/template.md](docs/adr/template.md)
- Operational memory log: [docs/memory/CHANGELOG.md](docs/memory/CHANGELOG.md)
- In-repo execution plan record: [docs/plans/our-echoes-multisite-plan.md](docs/plans/our-echoes-multisite-plan.md)

## Execution Plan Record

- During implementation, reference and update `docs/plans/our-echoes-multisite-plan.md` as the in-repo execution record.
- Keep the progress snapshot/checklist current as phases move forward.

## Canonical Product Roles

Use these exact terms in architecture docs, ADRs, plans, and code comments:

- Platform Owner - Owns platform policy and long-term direction.
- Platform Admin - Has global administrative access across all memorial sites.
- Memorial Admin - Manages a single memorial site (owners and admins were collapsed into this single role; see ADR-0019).
- Contributor - Can create or edit memorial content according to site permissions.
- Visitor — Unauthenticated public viewer of memorial content. Not a stored role.

Per-site flags that ride alongside roles (not roles themselves):

- `is_family` - Submissions by this member auto-approve.
- `is_unmoderated` - Submissions by this member auto-approve, independent of role and family flag (ADR-0019).
- `suspended_at` - When set, this member's writes are blocked on the site.

## What Counts as a Meaningful Change

A change is meaningful if it:

- Alters system boundaries, module responsibilities, or data flow.
- Introduces or replaces a durable technology or integration.
- Changes engineering policy, governance, or cross-team conventions.
- Changes role terminology, permission boundaries, or access policy.
- Resolves a notable incident, rollback, or migration outcome worth remembering.

## Required Agent Workflow

### Before meaningful changes

1. Read `docs/architecture/ARCHITECTURE.md`.
2. Read `docs/adr/README.md` and relevant ADRs.
3. Read recent entries in `docs/memory/CHANGELOG.md`.
4. Confirm role terms match the canonical list in this file.

### After meaningful changes

1. Update `docs/architecture/ARCHITECTURE.md` if the architecture baseline changed.
2. Create a new ADR from `docs/adr/template.md` if the decision is durable and non-trivial.
3. Add/update ADR index entry in `docs/adr/README.md`.
4. Append one dated entry to `docs/memory/CHANGELOG.md` using mandatory actor metadata.
5. Cross-link architecture, ADR, and memory entries with relative paths.
6. If auth or permissions changed, verify role names use canonical terminology.

## Actor Attribution (Mandatory)

All future updates to governance and memory docs must record who made the change.

- Scope: `AGENTS.md`, `docs/architecture/ARCHITECTURE.md`, `docs/adr/*`, and `docs/memory/CHANGELOG.md`.
- Every new memory entry must include:
  - `actor_type`: `human` or `agent`
  - `actor_name`: required
  - `actor_version`: required for agents; optional/blank for humans
- Agents must record both agent name and version (for example, `Codex` and `5.3`).

## Update Triggers (Explicit Protocol)

- Update architecture doc when: architecture baseline changes.
- Create ADR when: decision is durable, high-impact, or has meaningful trade-offs.
- Append memory log when: notable decision/event would help future agents.
- Cross-link changes by including links to all related architecture, ADR, and memory records.

## Keep It Lightweight

- Prefer short updates over long narratives.
- One clear ADR beats many partial notes.
- If no architecture-impacting decision occurred, do not create an ADR.

## Production Release Policy

- Feature, security, and database-migration PRs target `staging`, not `main`.
- `main` (Vercel Production for `www.ourechoes.org`) is updated exclusively via versioned Release PRs (`staging` → `main`) prepared with `pnpm release:prepare <patch|minor|major|X.Y.Z>` and gated on CI + an untagged SemVer version in `package.json` (`docs/adr/0029-staging-to-main-release-versioning.md`).