# ADR-0011: Admin URL split and host routing for memorial vs platform scope

- Status: Accepted
- Date: 2026-04-26
- Deciders: Platform Owner, agent
- Affected Roles: Platform Owner, Platform Admin, Memorial Owner, Memorial Admin
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

## Context

Until now `/admin/*` was a single shell that mixed memorial-scoped operations
(memorial setup, per-site approvals, timeline) with platform-scoped operations
(global users, account moderation, media reporting, logs, feedback). This was
confusing for memorial administrators (who saw platform-only items they could
not use) and risked memorial admins accidentally landing in platform-wide
surfaces. It also made local development harder because there was no
ergonomic way to distinguish "I'm acting as a memorial admin for Peter's site"
from "I'm acting as a platform admin for the whole platform" without
fragile query-string conventions.

## Decision

- Split the admin surface into two route trees:
  - `/admin/*` — Memorial Admin scope. Reachable on tenant hosts in production
    (`<slug>.ourechoes.org`) and `*.localhost:3000` in development. Authorized
    by `hasMemorialManagementRole` for the resolved tenant site, with
    `hasPlatformManagementRole` allowed as a fallback for platform staff.
  - `/platform-admin/*` — Platform Admin scope. Reachable on the canonical
    host in production (`ourechoes.org`) and plain `localhost:3000` in
    development. Authorized strictly by `hasPlatformManagementRole`.
- Teach `lib/tenancy/host-routing.ts` to recognize `<slug>.localhost` as a
  tenant subdomain in development, while keeping bare `localhost`,
  `127.0.0.1`, and `::1` on platform scope. For local hosts the canonical
  redirect is suppressed so dev never bounces to `https://ourechoes.org`.
- Layout-level redirects keep navigation natural:
  - Platform admin loading `/admin` on the canonical host is redirected to
    `/platform-admin`.
  - Memorial-only users loading `/admin` on the canonical host see a friendly
    notice with subdomain links (no platform UI exposure).
  - Platform admin loading `/platform-admin` on a tenant host is redirected
    back to `https://ourechoes.org/platform-admin`; memorial-only users see a
    "no platform access" notice.

## Consequences

- Pros:
  - The two roles see only the navigation and surfaces relevant to them.
  - Authorization for each tree is enforced by the layout, so individual
    pages can rely on their scope being established.
  - Local development gets a faithful tenant-host experience via
    `*.localhost`, without TLS or hosts-file changes.
- Trade-offs:
  - Platform admin pages had to physically move (`app/admin/users` →
    `app/platform-admin/users`, etc.) which churns import paths in tests and
    docs. Mitigation: server actions live next to their pages and are
    re-imported with the new path.
  - We now maintain two sidebars (`admin-sidebar.tsx`,
    `platform-admin-sidebar.tsx`) instead of one with conditional items.
    That's an acceptable cost for clarity.

## Alternatives Considered

- Keep a single `/admin/*` tree and gate items via the `platformOnly` flag in
  the sidebar. Rejected: route reachability still depended on user role, the
  pages still mixed scopes, and the URL did not communicate scope.
- Use a single `/admin/*` tree but switch behavior based on host alone.
  Rejected: same URL meaning two completely different things hides intent and
  complicates linking, bookmarks, and notification emails.

## Links

- Architecture section: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Host routing: [lib/tenancy/host-routing.ts](../../lib/tenancy/host-routing.ts)
- Platform-admin layout: [app/platform-admin/layout.tsx](../../app/platform-admin/layout.tsx)
- Memorial-admin layout: [app/admin/layout.tsx](../../app/admin/layout.tsx)
- Local development guide: [docs/ops/local-development.md](../ops/local-development.md)
- Memory log entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
