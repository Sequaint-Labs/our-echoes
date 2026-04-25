# ADR-0003: Tenant Role Model and RLS Foundation

- Status: Accepted
- Date: 2026-04-25
- Deciders: Platform Owner and Platform Admin delegates
- Affected Roles: Platform Owner, Platform Admin, Memorial Owner, Memorial Admin, Contributor, Visitor
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

## Context

Phase 2 established host-based tenant routing, but data access still used single-site assumptions and legacy profile flags (`is_admin`, `is_family`).
Before self-serve site creation and template cloning can proceed safely, authorization must be explicitly site-scoped and role-based with deny-by-default RLS across exposed tables.

## Decision

We establish a Phase 3 tenancy and authorization foundation:

- Add tenant anchor tables: `sites`, `site_memberships`, and `platform_memberships`.
- Introduce canonical enums for access roles:
  - Platform scope: `platform_owner`, `platform_admin`
  - Memorial scope: `memorial_owner`, `memorial_admin`, `contributor`
  - Visitor is modeled by public-view policy behavior, not a stored membership role.
- Add `site_id` to tenant-scoped content and operations tables so every row resolves to a site boundary.
- Replace permissive legacy policies with explicit deny-by-default RLS policies that require platform/site membership predicates.
- Keep elevated writes server-only by policy intent (`service_role`) for operational log tables.
- Add app-side authorization helpers that map canonical roles and support platform-vs-memorial scope checks.

## Consequences

- Pros: strict site boundaries become enforceable at the data layer before onboarding new tenant creation flows.
- Pros: canonical roles are now explicit and reusable across middleware, server actions, and future admin tooling.
- Pros: migration remains incremental via compatibility fallback logic while older profile-flag assumptions are phased out.
- Trade-off: SQL policy complexity increases and requires disciplined migration/testing before production rollout.
- Trade-off: narrowly-scoped `SECURITY DEFINER` helper functions are used for role predicates and must remain tightly controlled.

## Alternatives Considered

- Keep profile booleans (`is_admin`, `is_family`) as long-term authorization source.
  - Rejected: does not scale to per-site boundaries and increases cross-tenant risk.
- Delay RLS hardening until Phase 4 template/create flows are complete.
  - Rejected: would allow new features to ship before safe tenancy boundaries are guaranteed.
- Move all authorization logic to app-layer checks only.
  - Rejected: insufficient defense-in-depth without enforced database boundaries.

## Links

- Architecture baseline: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- ADR index: [docs/adr/README.md](README.md)
- Memory log: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
- Phase 3 migration: [scripts/015_multisite_tenancy_and_rls_foundation.sql](../../scripts/015_multisite_tenancy_and_rls_foundation.sql)