# ADR-0026: Custom Domains and Peter Nelson Memorial Parity

- Status: Accepted
- Date: 2026-11-24
- Deciders: Bryan Nelson, Antigravity (Gemini)
- Affected Roles: `Platform Owner`, `Platform Admin`, `Memorial Admin`, `Contributor`, `Visitor`
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

Canonical role vocabulary: `Platform Owner`, `Platform Admin`, `Memorial Admin`, `Contributor`, `Visitor`.

## Context

To support family-chosen personal domains (for example `peter.tudhopenelson.com`) and migrate the standalone `tanzo-labs/peter-nelson-memorial` deployment onto `OurEchoes.org` (`ECHO-20` & `ECHO-44`):

1. `proxy.ts` and `lib/tenancy/host-routing.ts` treated all non-`ourechoes.org` hostnames as platform scope.
2. Supabase Auth redirect allowlists do not support arbitrary third-party wildcard domains, so signing in on a custom domain cannot use `https://<custom>/auth/callback` directly.
3. Peter's memorial requires optional parity fields not yet modeled in `memorial-basics`: a separate `about_image_url`, structured *About* poem card (`about_poem_*`), *Beloved Family* note (`about_family_note`), and a per-site personal footer tribute line (`footer_tribute_line`), plus an idempotent cross-Supabase copy script.

## Decision

- **Custom domain schema & Vercel provisioning (`ECHO-20`)**: Add `public.site_domains` (`20261124193500_echo20_custom_domains.sql`) with strict FQDN checks, one-primary-per-site partial unique index, and deny-by-default RLS. Wire `lib/domains/custom-domains-core.mjs` + `lib/domains/vercel-domains.ts` to Vercel Domains API (`VERCEL_AUTH_TOKEN`, `VERCEL_PROJECT_ID`, `VERCEL_TEAM_ID`) with a local dev fallback when unconfigured, exposing UI in `/admin/site-settings` (`Memorial Admin`) and cross-site governance in `/platform-admin/domains` (`Platform Owner` / `Platform Admin`).
- **Routing & primary canonicalization**: Extend `proxy.ts` and `lib/tenancy/site-resolver.ts` to resolve `active` custom domains from `site_domains` (with short-lived TTL cache + `revalidateTag` invalidation), return `404` for unknown non-platform hosts, and `308` public `GET`/`HEAD` requests from `<slug>.ourechoes.org` to an `active` `is_primary` custom domain while keeping `/admin/*`, `/api/*`, `/auth/*`, and `/platform-admin/*` accessible on the subdomain.
- **Encrypted custom-domain auth handoff**: When signing in from a custom domain, `/auth/callback` runs on `www.ourechoes.org`, seals session/OTP parameters inside an AES-256-GCM + HMAC-SHA256 token (`lib/auth/custom-domain-handoff.mjs`, 60s TTL, AAD bound to target hostname), and redirects to `https://<custom-domain>/auth/handoff` to set host-only session cookies.
- **Peter Nelson parity & migration (`ECHO-44`)**: Extend `memorial_basics` (`lib/site-settings/memorial-basics.ts`, `app/admin/site-setup/memorial-basics-lifecycle.mjs`, `components/admin/memorial-basics-editor.tsx`, `app/(main)/about/page.tsx`, `components/footer.tsx`) with optional `about_image_url`, `about_poem_title`, `about_poem_body`, `about_poem_attribution`, `about_family_note`, and `footer_tribute_line`, and ship `scripts/ops/migrate-peter-memorial.mjs` (`--dry-run` / `--apply`) + `docs/ops/peter-memorial-migration.md`.

## Consequences

- **Pros**: Families get full custom-domain support with HTTPS and seamless auth without sacrificing `*.ourechoes.org` admin stability; Peter's memorial achieves 100% content/visual parity on OurEchoes with zero-DNS-downtime Vercel domain cutover.
- **Trade-offs**: `proxy.ts` performs a cached lookup against `site_domains` for unknown hostnames and subdomain primary-domain redirects; production custom domain provisioning requires `VERCEL_AUTH_TOKEN`, `VERCEL_PROJECT_ID`, and `VERCEL_TEAM_ID`.

## Alternatives Considered

- Wildcard Supabase redirect URLs (`https://*/auth/callback`): rejected because Supabase Auth rejects wildcard schemes/hosts across arbitrary domains.
- Hardcoding Peter-specific About/Footer sections in `our-echoes`: rejected in favor of generic optional `site_settings` keys available to any memorial.

## Links

- Architecture section updated: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- ADR index entry: [docs/adr/README.md](README.md)
- Memory log entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
