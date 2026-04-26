# ADR-0018: Unified "Manage Admins" Screen

- Status: Accepted
- Date: 2026-04-26
- Deciders: Platform Engineering
- Affected Roles: Platform Owner, Platform Admin, Memorial Owner, Memorial Admin, Contributor
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

Canonical role vocabulary: `Platform Owner`, `Platform Admin`, `Memorial Owner`, `Memorial Admin`, `Contributor`, `Visitor`.

## Context

Before this decision, platform-scoped admin management was split between two routes:

- `/platform-admin/users` ("Memorial Admins" in the sidebar) handled platform-level role lifecycle (add / suspend / reinstate / remove Platform Admin) plus per-user housekeeping (set password, edit name, delete user) and showed each user's site memberships read-only.
- `/platform-admin/sites/[siteId]` exposed per-site membership management as part of the site detail page; to make a user a Memorial Admin on three sites a Platform Admin had to navigate into each site individually.

This forced Platform Admins to context-switch between user-centric and site-centric views to do the most common admin task: "give Alice the right access on the right memorials." The two routes also fragmented mental model and search: typing a name in one place would not surface their memorial-site memberships as something actionable.

A unified, user-centric "Manage Admins" surface that covers both platform role and per-memorial roles in one place, with the same search, removes the friction without duplicating any pure logic.

## Decision

- Move the page to `/platform-admin/admins` and rename the sidebar entry to "Manage Admins". Preserve `/platform-admin/users` as a server-side redirect for in-flight bookmarks; do not break the URL.
- Keep authorization unchanged: Platform Owner / Platform Admin only; the page redirects to `/admin` for unauthorized users and to `/auth/login` for anonymous visitors.
- Reuse the existing pure-ESM lifecycle modules verbatim — `app/platform-admin/users/{platform-admin-lifecycle,delete-user,set-user-password,update-user-name}.mjs` for platform-level operations and `app/platform-admin/sites/site-membership-lifecycle.mjs` for cross-site member operations. No new role primitives, no duplicated authz code.
- Add thin Server Actions in `app/platform-admin/admins/actions.ts` (`addUserToSiteAsPlatformAdmin`, `changeUserSiteRoleAsPlatformAdmin`, `removeUserFromSiteAsPlatformAdmin`) that wrap the lifecycle helpers and call `revalidatePath` for the new admins route, the legacy `/platform-admin/users` redirect, the `/platform-admin/sites` listing, and the affected `/platform-admin/sites/[siteId]` detail page.
- Continue logging cross-site mutations through the same activity events the per-memorial Members page emits (`memorial_member_added`, `memorial_member_role_changed`, `memorial_member_removed`) but with `details.initiatedBy = "platform"` so platform-driven changes stay auditable and distinguishable from Memorial Owner / Memorial Admin actions on `/admin/members`.

## Consequences

- **Pros**
  - One screen, one search box, one Actions menu per user. Common workflow ("grant Alice Memorial Admin on three sites") is a single dialog.
  - Zero behavioral change to the per-memorial `/admin/members` page; Memorial Owners/Admins still manage their own sites with their own scoped authorization.
  - No new authz primitives. The cross-tenant write path was already established (Phase 13, ADR-0014) and is now simply more discoverable.
  - Old bookmarks keep working via the redirect; we can drop the redirect after a deprecation window.
- **Trade-offs**
  - The unified page now does three queries up front: `auth.admin.listUsers`, `platform_memberships`, `site_memberships` joined to `sites` plus best-effort `memorialDisplayName` resolution per site. Cost is bounded by `PAGE_SIZE = 200` and the active site count and is acceptable for an admin-only surface.
  - The "Manage site memberships" dialog reads from the latest server snapshot of `users` after `router.refresh()`, so per-mutation feedback is one round-trip. We accept this rather than maintaining a parallel client-side membership cache.
  - Two server-action surfaces now exist for the same lifecycle helpers (`app/platform-admin/sites/[siteId]/actions.ts` and `app/platform-admin/admins/actions.ts`). They differ only in which paths they revalidate; the underlying writes are identical.

## Alternatives Considered

- **Add a "Manage members" link inside `/platform-admin/users`'s site-membership column.** Rejected: still two pages, still asks the operator to navigate into a site to make changes; doesn't fix the underlying split.
- **Move per-site membership management into a tab on `/platform-admin/sites/[siteId]`.** Rejected: site-centric, not user-centric. Same friction in the opposite direction.
- **Build a dedicated `app/platform-admin/admins/site-membership-lifecycle.mjs` that re-implements the lifecycle with a `platform_admin` actor.** Rejected as duplication: `app/platform-admin/sites/site-membership-lifecycle.mjs` already authorizes Platform Owner / Platform Admin and stamps activity logs with `initiatedBy: "platform"`. Adding a parallel module would split test coverage and invariants.

## Links

- Architecture section updated: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md) — "Platform User Management and Password Reset"
- ADR index entry: [docs/adr/README.md](README.md)
- Memory log entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
- Related ADRs: [ADR-0011](0011-admin-url-split-and-host-routing.md), [ADR-0014](0014-user-deletion-cascade-and-content-preservation.md)
- New page: `app/platform-admin/admins/page.tsx`
- New client: `app/platform-admin/admins/admins-client.tsx`
- New actions: `app/platform-admin/admins/actions.ts`
- Reused lifecycle: `app/platform-admin/sites/site-membership-lifecycle.mjs`
- New tests: `tests/platform-admin-site-membership.test.mjs`
