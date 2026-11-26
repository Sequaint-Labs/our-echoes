# ADR-0025: P0 RLS, Family-Only Media Privacy, and Auth Hardening

- Status: Accepted
- Date: 2026-11-24
- Deciders: Bryan Nelson, Antigravity (Gemini)
- Affected Roles: `Platform Owner`, `Platform Admin`, `Memorial Admin`, `Contributor`, `Visitor`
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

Canonical role vocabulary: `Platform Owner`, `Platform Admin`, `Memorial Admin`, `Contributor`, `Visitor`.

## Context

A pre-marketing security and RLS audit (`ECHO-39`) identified critical tenant-isolation, privacy, and authentication vulnerabilities on `OurEchoes.org`:

1. First-time authenticated contributors could not submit photos, tributes, comments, or hearts because Postgres `INSERT` policies required an existing `site_memberships` row before `ensureContributorMembership` ran, while browser inserts could also supply `status = 'approved'` directly.
2. `visibility = 'family_only'` media and messages were readable by ordinary `Contributor` members and stored in the public `memorial-media` storage bucket.
3. Memorial Admins could trigger cross-tenant account takeovers via plaintext temporary password resets (`resetSiteMemberPasswordWithDeps`) and overwrite global `profiles.full_name` values for users shared across multiple sites.
4. `public.profiles` exposed `email` to `anon` and `authenticated` PostgREST queries (`USING (true)`).
5. `/api/notifications/send` accepted unauthenticated requests, did not HTML-escape user-supplied fields in email templates, and pointed links to `www.ourechoes.org` instead of the memorial's tenant host.
6. Instant signup and `/create` lacked bot protection/rate limits, unverified instant-signup accounts could publish memorials immediately, and member email lookups hit a 200-user `auth.admin.listUsers` cap.

## Decision

- **Membership-first writes + SQL status guard**: `ensureContributorMembership` runs before content/heart inserts (with `site_memberships` auto-creation for non-suspended users on available sites), and Postgres RLS (`20261124193000_echo39_p0_security_and_rls_fixes.sql`) allows non-suspended authenticated users to insert on publicly available sites while restricting `status = 'approved'` on `INSERT`/`UPDATE` to `public.can_auto_approve_content(auth.uid(), site_id)` or site/platform managers. Failed client uploads clean up newly uploaded storage objects.
- **Strict `family_only` privacy & private bucket**: `public.can_view_family_content(actor_id, site_id)` and `lib/authz/family-visibility.*` restrict `family_only` records to the author, active `Platform Owner` / `Platform Admin`, active `Memorial Admin`, or active `is_family = true` members. `family_only` uploads target the private `memorial-family-media` bucket (`public = false`) and are rendered via short-lived server-signed URLs (`lib/authz/family-media-urls.*`).
- **Cross-tenant member scoping & `profiles.email` lockdown**: Revoke `SELECT` on `public.profiles` from `anon`/`authenticated` and re-grant only non-email columns; expose `get_own_profile_email()` for self-reads and move server-side email checks (`checkEmailRegistered`) to the service-role client. Remove Memorial Admin password resets and temporary-password exposure in favor of magic-link invites, and block Memorial Admins from renaming users who belong to multiple memorials.
- **Authenticated notifications, XSS escaping, and paginated lookups**: Require authenticated callers + authorization checks on `/api/notifications/send`, HTML-escape all user-supplied email template fields (`lib/email-templates.mjs`), resolve tenant links via `resolveTenantNotificationOrigin` (preferring primary custom domain, then `<slug>.ourechoes.org`), and replace 200-user `listUsers` calls with `lib/users/find-user-by-email.mjs`.
- **Abuse controls & publish verification**: Add sliding-window rate limits (`lib/security/rate-limit.mjs`) and optional Cloudflare Turnstile verification (`lib/security/turnstile.*`) on instant signup and `/create`, and gate non-platform `Memorial Admin` publishing (`setPublishStateWithDeps`) until an instant-signup account verifies via email link (`/auth/callback` sets `app_metadata.email_verified_by_link = true`).

## Consequences

- **Pros**: Eliminates anonymous `profiles.email` scraping, cross-tenant password resets, `family_only` leaks, unauthenticated email-relay abuse, and 200-user invite lookup failures; protects signup/create endpoints against automated spam.
- **Trade-offs**: Legacy `family_only` objects already in `memorial-media` remain served via signed URLs but still live in that bucket unless migrated; Turnstile enforcement in production relies on `TURNSTILE_SECRET_KEY` and `NEXT_PUBLIC_TURNSTILE_SITE_KEY` being configured in Vercel.

## Alternatives Considered

- Moving all media to a single private bucket immediately: rejected for this P0 patch to avoid breaking cached/public gallery performance for public photos while immediately isolating `family_only` uploads.
- Blocking instant signup completely with mandatory email confirmation before contributing: rejected to preserve low-friction guest tribute submission while still gating public memorial publishing on email-link verification.

## Links

- Architecture section updated: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- ADR index entry: [docs/adr/README.md](README.md)
- Memory log entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
