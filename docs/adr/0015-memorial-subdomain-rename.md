# ADR-0015: Memorial subdomain rename from Memorial Basics editor

- Status: Accepted
- Date: 2026-04-26
- Deciders: Platform Owner
- Affected Roles: Memorial Owner, Platform Owner, Platform Admin, Memorial Admin
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

## Context

Until now the site `slug` (which drives `<slug>.ourechoes.org`) was assigned at create time and never changeable from the UI. Owners that mistyped or wanted a different subdomain pre-launch had no self-service path. The Memorial Basics editor at `/admin/site-setup` is the natural surface for this since it already governs other identity fields (name, dates, hero, about copy).

## Decision

- Allow renaming the `public.sites.slug` after creation from the Memorial Basics editor.
- Authorization: only the Memorial Owner of the target site, or an active Platform Owner / Platform Admin, may change the slug. Memorial Admins can edit the rest of the basics but cannot rename the subdomain.
- Reuse the existing create-page slug validation: same `SLUG_PATTERN` (`/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/`) and the same `checkSlugAvailability` server action for live UX feedback.
- Reject reserved slugs (`www`, `admin`, `api`, `app`, `auth`, `platform-admin`, `create`, `mail`, `static`, `assets`, `localhost`) in the lifecycle module — host-routing already filters a smaller subset, but the editor enforces a fuller list defensively.
- Old subdomains 404 immediately after rename. We accept this for now because the platform is pre-launch; a `site_slug_aliases` redirect table is left as a TODO in `app/admin/site-setup/memorial-basics-lifecycle.mjs`.
- Audit every rename via a new `memorial_slug_changed` activity-log event with `{ old_slug, new_slug, site_id }`.

## Consequences

- Pros: Owners can self-correct typos and rebrand pre-launch without engineering involvement; platform admins gain a non-SQL knob.
- Pros: Reusing the create-page availability action keeps validation rules in exactly one place.
- Trade-off: Renaming silently breaks any external links, previously copied URLs, and bookmarks that still target the old subdomain. Acceptable pre-launch; revisit before public marketing campaigns.
- Trade-off: A future alias table will need to coordinate with `lib/tenancy/site-resolver.ts` and host routing, including suspended/deleted-site policy.

## Alternatives Considered

- Add an alias table now so old subdomains keep resolving. Rejected for this pass to keep the change surface small; recorded as a follow-up TODO in the lifecycle module and in the memory log.
- Restrict slug changes to Platform Admins only. Rejected — Memorial Owners already control identity-defining fields like the memorial name; the subdomain is in the same trust tier for them.
- Allow Memorial Admins to rename. Rejected — the owner is the canonical authority over the memorial's public address; admin delegation is for day-to-day content moderation.

## Links

- Lifecycle core: [app/admin/site-setup/memorial-basics-lifecycle.mjs](../../app/admin/site-setup/memorial-basics-lifecycle.mjs)
- Server action: [app/admin/site-setup/memorial-basics-actions.ts](../../app/admin/site-setup/memorial-basics-actions.ts)
- Editor UI: [components/admin/memorial-basics-editor.tsx](../../components/admin/memorial-basics-editor.tsx)
- Tests: [tests/memorial-basics.test.mjs](../../tests/memorial-basics.test.mjs)
- ADR index: [docs/adr/README.md](README.md)
- Memory log entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
