# ADR-0019: Collapse Memorial Owner into Memorial Admin and add per-site `is_unmoderated` flag

- Status: Accepted
- Date: 2026-04-27
- Deciders: Platform Owner
- Affected Roles: Platform Owner, Platform Admin, Memorial Admin, Contributor, Visitor
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

## Context

Two tightly coupled changes ship together:

1. The original tenant role model (ADR-0003) defined two memorial-tier roles: `memorial_owner`
   and `memorial_admin`. In practice the distinction added complexity (last-owner protection,
   ownership transfer flow, role pickers with three values) without product value: every
   feature gated on owner was also fine for admin, and we always granted a single owner per
   site at creation. The "transfer ownership" surface was rarely used and confused operators.
2. Today, content moderation bypass is implicitly tied to role + family flag: members posting
   with `role IN ('memorial_owner','memorial_admin')` or `is_family = true` get
   `status='approved'`, everyone else gets `status='pending'`. We need a per-user override
   that lets a Memorial Admin trust an individual contributor without promoting them or
   marking them as family.

## Decision

- **Collapse `memorial_owner` into `memorial_admin`.** All existing `memorial_owner` rows in
  `public.site_memberships` are rewritten to `memorial_admin`. The `public.memorial_role`
  enum *type* keeps the legacy value to avoid cascading rename-and-rebuild through every
  RLS policy and `has_site_role` reference; a `CHECK` constraint on `site_memberships.role`
  blocks any new insert/update with `'memorial_owner'`. Application code reading legacy
  databases normalizes `memorial_owner` -> `memorial_admin` during the transition window.
  The "transfer ownership" UI, server action, and lifecycle helper are removed.
- **Add `site_memberships.is_unmoderated BOOLEAN NOT NULL DEFAULT false`** with a partial
  index on `(site_id) WHERE is_unmoderated = true`. Memorial Admins (or Platform managers)
  can flip this per user. Visitors flagged unmoderated are auto-promoted to `contributor`
  with the flag set. Moderation status (`lib/contribution-status.ts`) treats
  `is_unmoderated = true` the same as `memorial_admin` or `is_family = true`: the
  caller's submission is auto-approved.

## Consequences

- Pros:
  - Simpler role mental model: there is now a single managing role per memorial.
  - Removes a class of edge cases (last-owner protection, owner transfer, owner-only slug rename).
  - Per-user moderation override decouples trust from role/family without a coarse feature flag.
- Trade-offs:
  - Legacy databases keep `memorial_owner` as an enum value indefinitely. We accept the dead
    value rather than rebuild the type and every dependent RLS policy.
  - Application code must continue normalizing legacy `memorial_owner` rows for some time;
    this is centralized in `normalizeMemorialRole` helpers and `getSiteRoles` shims.

## Alternatives Considered

- **Drop the `memorial_owner` enum value via rename-and-rebuild.** Rejected: cascades
  through `has_site_role(uuid, uuid, memorial_role[])`, every RLS policy that lists
  `'memorial_owner'`, and old migrations. Large blast radius for no functional gain.
- **Implement moderation override as a Postgres trigger on `media`/`messages`/`comments`.**
  Rejected: the existing pattern routes inserts through Server Actions and computes
  `status` in TypeScript via `lib/contribution-status.ts::moderationStatusForUser`. Adding
  a trigger duplicates the rule and forces it to read membership flags from inside the
  database; the action-side approach reuses the existing single source of truth and
  benefits from the same integration tests.
- **Promote unmoderated users to `memorial_admin`.** Rejected: that grants management
  permissions and clutters the admin set. The flag is intentionally narrower.

## Links

- Architecture section updated: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- ADR index entry: [docs/adr/README.md](README.md)
- Memory log entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
- Migration: `supabase/migrations/20260427100000_collapse_memorial_owner_and_add_unmoderated.sql`
- Supersedes role-tier portion of: [ADR-0003](0003-tenant-role-model-and-rls-foundation.md)
