# ADR-0002: Canonical Host Routing Foundation

- Status: Accepted
- Date: 2026-04-25
- Deciders: Platform Owner and Platform Admin delegates
- Affected Roles: Platform Owner, Platform Admin, Memorial Owner, Memorial Admin, Contributor, Visitor
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

## Context

OurEchoes.org is moving from a single-site memorial application to a multisite platform with tenant hosts under `*.ourechoes.org`.
Before adding tenant schema and database resolution, the platform needs deterministic host routing rules and safe tenant slug guard rails.

## Decision

We establish a host routing foundation in middleware:

- Treat `ourechoes.org` and `www.ourechoes.org` as platform hosts.
- Permanently redirect `ourechoes.com` and `www.ourechoes.com` to canonical `.org`.
- Resolve `*.ourechoes.org` as tenant context only when slug format is valid and not reserved.
- Reserve obvious collision slugs (`www`, `admin`, `api`) and redirect those requests to canonical platform host instead of tenant resolution.
- Forward normalized routing context through request headers (`scope`, `resolved host`, `tenant slug`) so future tenant DB resolution can bind by host without reshaping route structure in this phase.

## Consequences

- Pros: immediate canonical domain enforcement and SEO-safe permanent redirects.
- Pros: tenant host detection is centralized and reusable for later DB-backed site resolution.
- Pros: guard rails reduce accidental namespace collisions before self-serve site creation launches.
- Trade-off: tenant context is currently routing/header-based only; full tenant data binding is deferred to later phases.

## Alternatives Considered

- Defer host routing until tenant schema and site creation are fully implemented.
  - Rejected: would delay canonical redirect behavior and increase rework risk in middleware/auth integration.
- Rewrite tenant hosts to tenant-prefixed URL paths in middleware during this phase.
  - Rejected: unnecessary URL coupling before final tenancy data model decisions.

## Links

- Architecture baseline: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- ADR index: [docs/adr/README.md](README.md)
- Memory log: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)