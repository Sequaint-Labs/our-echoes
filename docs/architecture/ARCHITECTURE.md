# Architecture Source of Truth

This file is the single architecture source of truth for this repository.
Agents and contributors should treat it as the current map of how the system is organized.
Updated by: Antigravity Gemini (agent) on 2026-11-28.

## Scope

Current scope covers repository governance for architecture knowledge:

- One canonical architecture document (this file).
- ADRs for durable technical decisions.
- A lightweight memory changelog for notable events and outcomes.

## Canonical Product Roles

Use this role vocabulary consistently across architecture docs, ADRs, and plans:

- Platform Owner - Owns platform policy and long-term direction.
- Platform Admin - Has global administrative access across memorial sites.
- Memorial Admin - Manages one memorial site (owners and admins were collapsed into this single role; see ADR-0019).
- Contributor - Can contribute content according to site permissions.
- Visitor - Unauthenticated public viewer of memorial content. Not a stored role.

Per-site membership flags ride alongside roles (not roles themselves):
`is_family`, `is_unmoderated` (ADR-0019), and `suspended_at`. Any of `memorial_admin`,
`is_family = true`, or `is_unmoderated = true` on the active site causes a member's
submitted media/messages/comments to land with `status = 'approved'`; otherwise they
land with `status = 'pending'`. Computation lives in `lib/contribution-status.ts`.

## Canonical References

- ADR index and process: [docs/adr/README.md](../adr/README.md)
- ADR template: [docs/adr/template.md](../adr/template.md)
- Memory changelog: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
- Agent operating protocol: [AGENTS.md](../../AGENTS.md)

## Current Architecture Snapshot

The repository currently contains:

- Next.js App Router web application in the repository root (`app/`, `components/`, `lib/`, `proxy.ts` (Next.js 16 proxy file convention; renamed from `middleware.ts`), `supabase/migrations/`, and supporting config).
- Root open-source governance files: [`LICENSE`](../../LICENSE) (`GNU AGPL v3.0`), [`README.md`](../../README.md), [`CONTRIBUTING.md`](../../CONTRIBUTING.md), [`SECURITY.md`](../../SECURITY.md), and [`CODE_OF_CONDUCT.md`](../../CODE_OF_CONDUCT.md).
- `docs/architecture/` for architecture source of truth.
- `docs/adr/` for decision records and index.
- `docs/memory/` for notable decision and event memory.

### Site Naming: Internal Label vs. User-Facing Memorial Name

- `public.sites.name` is an **internal label** set once at memorial creation
  (`app/create/actions.ts`) and never edited by user-facing UI. It is retained as
  a stable operational identifier for platform-admin tooling, audit logs, and
  exports. Treat it as a slug-adjacent ops field.
- The **user-facing memorial name** is stored in `public.site_settings` under
  `key='memorial_name'` and edited from the Memorial Basics editor at
  `/admin/site-setup`. The public site, About page, emails, and the entire
  admin shell read this value via `getMemorialBasics(siteId)` in
  [`lib/site-settings/memorial-basics.ts`](../../lib/site-settings/memorial-basics.ts).
- All user-visible labels in `/admin/*` and `/platform-admin/*` (headers,
  breadcrumbs, sidebar "Active memorial", picker cards, danger-zone titles)
  resolve through the pure helper
  [`memorialDisplayName`](../../lib/site-display/memorial-display-name.ts)
  with the fallback chain `memorialName → sites.name → slug → "Memorial"`.
  The platform-admin sites table surfaces both: a primary "Memorial" column
  for what visitors see, and an "Internal label" column for ops staff
  identification.

### Request Routing Baseline (Phase 1-2)

- Canonical platform domain is `ourechoes.org`; the canonical platform **host**
  for outbound URLs is `www.ourechoes.org` (see ADR-0022). The bare apex 307s
  to www at the edge, which silently breaks Stripe webhooks and other
  no-follow-redirect integrations, so any code that constructs an absolute
  platform URL goes through [`lib/env/site-origin.ts`](../../lib/env/site-origin.ts)
  (`getSiteOrigin()` / `getSiteHost()`). Tenant subdomains
  (`<slug>.ourechoes.org`) are unaffected and continue to use the bare apex.
- Platform routes are served on `ourechoes.org` and `www.ourechoes.org`.
- Legacy `ourechoes.com` and `www.ourechoes.com` are permanently redirected to canonical `.org`.
- `*.ourechoes.org` is treated as tenant host context when slug passes guard rails.
- **Custom domains ([ADR-0026](../adr/0026-custom-domains-and-peter-memorial-parity.md))**: `public.site_domains` maps verified external hostnames (for example `peter.tudhopenelson.com`) to memorial sites via Vercel Domains API (`lib/domains/vercel-domains.ts`, `lib/domains/custom-domains-core.mjs`). `proxy.ts` and `lib/tenancy/site-resolver.ts` resolve `active` custom domains via `lib/domains/resolve-custom-domain.ts`, 308 public `GET`/`HEAD` requests from `<slug>.ourechoes.org` to an `active` `is_primary` custom domain (excluding `/admin`, `/api`, `/auth`, `/platform-admin`), and hand off custom-domain auth sessions from `www.ourechoes.org/auth/callback` to `/auth/handoff` via AES-256-GCM + HMAC-SHA256 tokens (`lib/auth/custom-domain-handoff.mjs`). Management UI lives at `/admin/site-settings` (`Memorial Admin`) and `/platform-admin/domains` (`Platform Owner` / `Platform Admin`).
- Reserved or invalid tenant slugs (for example `www`, `admin`, `api`) are rejected from tenant resolution and redirected to canonical platform host.
- Middleware sets normalized request headers for routing scope and tenant slug to support future tenant database resolution without changing URL structure in this phase.

Related decisions: [ADR-0002](../adr/0002-canonical-host-routing-foundation.md), [ADR-0026](../adr/0026-custom-domains-and-peter-memorial-parity.md)

### Tenancy and Authorization Baseline (Phase 3)

- Tenant model now introduces `sites`, `site_memberships`, and `platform_memberships` as canonical access-control anchors.
- Canonical role mapping is enforced with dedicated enums:
  - Platform tier: `platform_owner`, `platform_admin`
  - Memorial tier: `memorial_admin`, `contributor` (the legacy `memorial_owner` enum value
    remains for backward compatibility, but a `CHECK` constraint blocks new inserts; see
    ADR-0019).
  - Visitor remains behavior-based public read access.
- Tenant-scoped tables carry `site_id` to ensure explicit site boundaries for content and operational records.
- RLS policy posture is deny-by-default with explicit policies per table and explicit role checks by site/platform scope.
- Authorization checks do not depend on mutable `user_metadata`; role checks flow through membership tables and controlled helper functions.
- App-side authorization utilities now provide canonical role mapping and scope-aware checks to support later phases.
- Narrow `SECURITY DEFINER` helpers are used only for policy role predicates; if public-facing views are added later they should prefer `security_invoker`.
- **P0 RLS, privacy, and auth hardening ([ADR-0025](../adr/0025-p0-rls-family-privacy-and-auth-hardening.md))**:
  - Migration `20261124193000_echo39_p0_security_and_rls_fixes.sql` restricts `visibility = 'family_only'` reads to authors, active `Platform Owner`/`Platform Admin`, active `Memorial Admin`, or active `is_family = true` members (`can_view_family_content`), lets non-suspended authenticated visitors insert on available sites before `ensureContributorMembership` completes while preventing browser spoofing of `status = 'approved'` (`can_auto_approve_content`), revokes `SELECT (email)` on `public.profiles` from `anon`/`authenticated`, and creates the private `memorial-family-media` storage bucket (`public = false`).
  - `family_only` uploads target `memorial-family-media` and are served via short-lived server-signed URLs (`lib/authz/family-media-urls.*`); failed DB inserts remove newly uploaded storage objects.
  - `Memorial Admin` password resets and cross-site member renames are blocked; member email lookups paginate via `lib/users/find-user-by-email.mjs`.
  - `/api/notifications/send` requires an authenticated, authorized caller, escapes HTML in `lib/email-templates.mjs`, and builds links via `lib/notifications/tenant-view-url.mjs` (preferring primary custom domain, then `<slug>.ourechoes.org`).
  - Instant signup and `/create` apply sliding-window rate limits (`lib/security/rate-limit.mjs`) and Cloudflare Turnstile (`lib/security/turnstile.*`); instant-signup accounts must verify via email link before publishing a memorial (`setPublishStateWithDeps`).

Related decisions: [ADR-0003](../adr/0003-tenant-role-model-and-rls-foundation.md), [ADR-0025](../adr/0025-p0-rls-family-privacy-and-auth-hardening.md)

### Template-On-Create and Site-Scoped Admin Starter (Phase 4)

- Platform route `/create` now provisions a new site from a template baseline:
  - pre-auth first step captures memorial-person draft details (starting with remembered name) before signup/sign-in,
  - creates `sites` and initial `site_memberships` (`memorial_admin`; ADR-0019),
  - seeds starter records for timeline event types, timeline events, messages, media, and site settings.
- Pre-auth create draft data now survives authentication and repopulates post-auth create setup inputs.
- A request-aware site resolver now binds app behavior to tenant host context first, then query fallback (`?site=<slug>`) for local and platform-surface testing.
- New memorial setup surface `/admin/site-setup` provides direct click-through edit/upload entry points to seeded sections.
- Core public/admin flows now pass site context through route links and query filters where implemented in this phase.
- Platform root scope now defaults to a platform/template-first homepage and no longer implicitly resolves to the `legacy` memorial site.
- Legacy content renders only when a site is explicitly targeted (tenant host or `?site=<slug>` in local testing).
- Email auth callback continuation now uses a stable callback URL with a short-lived post-auth redirect cookie, reducing redirect URL allow-list fragility for non-root paths.

Related decisions: [ADR-0004](../adr/0004-template-create-and-site-scoped-starter.md), [ADR-0010](../adr/0010-pre-auth-create-intake-and-auth-redirect-cookie.md)

### Theme Catalog Scaffolding (Phase 5 Foundation)

- Added initial platform-managed theme catalog schema (`theme_catalog`) and per-site pinned assignment (`site_theme_assignments`).
- Baseline theme seed (`legacy-classic`) and initial assignment provide a non-breaking starting point for future theme migration UX.
- RLS policies for theme tables are role-scoped to platform and memorial management contexts.

Related decision: [ADR-0005](../adr/0005-theme-catalog-scaffolding.md)

### Platform Analytics Foundation (PostHog)

- Added app-wide PostHog provider wiring at root layout so platform and memorial routes share one analytics baseline.
- PostHog initializes only from env (`NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`), with no embedded keys or hosts in code.
- Baseline tracking now captures safe manual `$pageview` events on route changes.
- Structured tracking helper supports consistent event properties with optional site context (`site_slug`, `site_id`) when available.

Related decision: [ADR-0006](../adr/0006-posthog-foundation.md)

### Analytics & Consent (GA4 + GTM + PostHog with Consent Mode v2)

- Visitor analytics now run under an EU-first, anonymous-before-consent baseline:
  - **Google Tag Manager** container `GTM-N88J8PK4` (override via `NEXT_PUBLIC_GTM_ID`) loads **Google Analytics 4** measurement `G-VYVDZF3Q0M` (override via `NEXT_PUBLIC_GA_ID`).
  - The previous direct `@next/third-parties/google` GA4 tag is removed; GTM is the single owner of GA4 loading.
  - Google Consent Mode v2 defaults are emitted in `<head>` before the GTM loader: `analytics_storage`, `ad_storage`, `ad_user_data`, `ad_personalization` all `denied`; `functionality_storage` and `security_storage` `granted`; `url_passthrough` and `ads_data_redaction` enabled so Google tags fire only as cookieless / redacted pings until the visitor consents.
  - The GTM `<noscript>` iframe is rendered at the top of `<body>`.
- A consent UI surface (`components/analytics/consent-provider.tsx`, `consent-banner.tsx`, `consent-preferences-dialog.tsx`, `cookie-preferences-link.tsx`) manages state via React context. Visitor choice is persisted in a first-party `oe_consent` cookie (Path=/, Max-Age=180 days, SameSite=Lax, Secure in production) and mirrored to `localStorage`. Re-prompt fires after 180 days or when the schema version changes.
- PostHog is gated on consent:
  - Pre-consent: initialized with `persistence: 'memory'`, `disable_persistence: true`, `disable_session_recording: true`, `disable_surveys: true`, no identify call → no `ph_*` cookies are written.
  - On consent: `posthog.set_config({...})` switches to `localStorage+cookie` persistence and re-enables session recording / surveys, then `posthog.opt_in_capturing()` is called (no SDK re-init).
  - On revoke: `posthog.opt_out_capturing()` + `posthog.reset()` clear stored ids and stop capture.
- "Cookie preferences" lives in the global footer and re-opens the preferences dialog at any time.
- Privacy policy (`app/(main)/privacy-policy/page.tsx`) discloses GA4 (via GTM) and PostHog as named providers, the cookieless / memory-only pre-consent posture, the legitimate-interest legal basis pre-consent and consent-based legal basis post-consent, and the right to withdraw via the footer control.

Related decision: [ADR-0012](../adr/0012-analytics-and-consent-mode.md)

### Theme Assignment Runtime and Origin-Story Governance (Phase 5/6 MVP)

- Theme catalog is now consumed in runtime app flows:
  - root layout resolves active site theme context and publishes `data-theme-*` markers,
  - memorial setup now exposes site-scoped theme assignment and pinning controls.
- Theme seeding now supports at least two published catalog entries to make assignment and pinning testable in admin flows.
- Origin-story surfaces now include:
  - homepage module with visibility controls (`off/light/full`),
  - dedicated `/our-story` route for full narrative,
  - lightweight onboarding reference in `/create`.
- Origin-story copy is a single platform-global record stored in `public.platform_settings` (key/value with `updated_by` attribution; RLS allows public reads but restricts writes to active Platform Owner / Platform Admin). It is rendered ONLY on the canonical (apex/www) homepage — tenant memorial homepages no longer render the origin-story module.
- Role boundaries are explicit: Platform Owner/Platform Admin can govern origin-story copy and visibility; memorial-scoped management can assign/pin themes only for their site.

Related decisions: [ADR-0007](../adr/0007-theme-runtime-and-origin-story-governance-mvp.md), [ADR-0017](../adr/0017-origin-story-is-platform-global.md)

### Layout Version Migration and Dignity-First Support Scaffolding (Phase 5/6/7 MVP)

- Added layout/version governance data model:
  - `layout_version_catalog`,
  - `site_layout_version_assignments` (current/previous + pinned),
  - `layout_version_migrations` (migrate/rollback/pin_update audit trail).
- Runtime now resolves per-site layout version alongside theme and publishes `data-layout-version-*` attributes on the root `<body>`.
- Memorial setup now exposes layout version controls:
  - select version,
  - pin or unpin,
  - one-step rollback to previous assigned version.
- Role boundaries are preserved:
  - Platform Owner/Platform Admin can manage all layout versions.
  - Memorial Admin can opt into published versions for their site and rollback within site scope.
- Origin-story donation visibility now propagates into non-intrusive support surfaces:
  - footer support prompt,
  - dedicated `/support` page.
- Support prompt governance now includes placement mode control (`off`, `footer_only`, `footer_and_page`) so Platform Owner/Platform Admin can tune surface intensity without code changes.
- Donation UX is now live (one-time EUR donations to OurEchoes.org via Stripe Checkout): the `/support` page hosts a real donation form (preset amounts + custom amount + optional donor name/email/message), the footer carries a discreet "Support OurEchoes.org" link, and `/support/thanks` reads the Checkout Session straight from Stripe. Webhook (`/api/stripe/webhooks`) is idempotent through `donation_webhook_events`, handles `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `payment_intent.payment_failed`, `charge.refunded`, and `refund.updated`, and emits PII-free `donation_succeeded` / `donation_refunded` activity log entries.
- Donations funnel dashboard at `/platform-admin/donations` (Platform Owner / Platform Admin only) shows three stages — page views, donations started, donations succeeded — with KPI cards for the selected window (7d / 30d / 90d / all-time), a Started → Succeeded conversion line, and 50-row paginated detail tables per stage. The "Total raised (EUR)" KPI is **net of refunds**; a "Refunded" mini-stat under the conversion line shows the refunded amount, refunded count, and refund rate (refunded / succeeded). Stage 3 rows render a status pill (`Succeeded` / `Partially refunded` / `Refunded`) and inline `(refunded €X.XX)` next to the original amount. Range semantics for refunds: refunds are bucketed by their **original charge** date (`donation_intents.completed_at`), not by the refund event time — so a refund processed today for a charge from last month does not appear in the current 7d/30d window. The dashboard reads `donation_intents` and `donation_receipts` directly via the service-role admin client and counts page views from `activity_logs` rows with action `donation_page_viewed`. Stage 1 is instrumented with a tiny client tracker on `/support` that POSTs to `/api/activity/log/page-view` (Option B; avoids RSC re-render double-counting). Country is displayed as `—` until a follow-up persists `customer_details.address.country` from the Stripe webhook.
- Refund persistence: `public.donation_receipts` carries `refunded_amount` (cents), `refunded_at`, `refund_reason`, and `refund_status` (`partial` / `full` / NULL). The webhook resolves the receipt by `stripe_payment_intent_id` (falling back to `stripe_charge_id`); on a race with `checkout.session.completed` (receipt not yet inserted) the handler is a no-op so Stripe can retry. `refund.updated` with `failed` / `canceled` rolls the receipt's refund columns back to NULL when the recorded refund matches.

Related decisions: [ADR-0008](../adr/0008-layout-version-migration-and-support-scaffolding.md), [ADR-0020](../adr/0020-stripe-donation-flow.md)

### Moderation and Media Reporting Baseline (Phase 9/10 Non-Stripe)

- Moderation operations now include clearer platform operator pathways from `/admin/moderation` (memorial scope) to account moderation, policy docs, logs, and reporting under `/platform-admin/*`.
- Platform admin media reporting is now available at `/platform-admin/reporting/media` with date-window controls and per-site/global counts for:
  - photo uploads,
  - video uploads,
  - upload failures (`media_upload_failed` activity events).
- Reporting is currently aggregate-count based to keep retention and payload scope minimal in this slice.
- Root and supporting surfaces continue platform-first behavior unless a memorial site is explicitly targeted.

Related decision: [ADR-0009](../adr/0009-non-stripe-moderation-and-media-reporting-baseline.md)

### Brand Surface (EchoesMark)

- `components/branding/echoes-mark.tsx` is the canonical OurEchoes brand mark and is rendered consistently across:
  - public **header** (`components/header-client.tsx`) and **footer** (`components/footer.tsx`),
  - the **login card** (`app/auth/login/page.tsx`),
  - the **memorial admin sidebar** (`components/admin/admin-sidebar.tsx`),
  - the **platform admin sidebar** (`components/admin/platform-admin-sidebar.tsx`).
- The brand link is always shown in the public header (no longer suppressed on tenant homepages).
- `app/icon.svg` / `app/apple-icon.png` provide the matching favicon and Apple touch icon so the mark also appears in browser tabs and home-screen installs.
- `app/admin/site-setup` was reduced to a header + Memorial Basics editor; the Upload, Timeline, Messages, and Media-moderation quick-action cards were removed in favor of sidebar navigation to those tools.

### Per-Site Color Palette (Phase 16)

- `public.sites.theme JSONB NULL` stores an optional per-site palette. NULL means
  "use platform default" (the `oklch()` values in `app/globals.css`); otherwise
  the column holds `{ preset, tokens }` where `preset` is one of `warm-classic`
  (default), `soft-spring`, `ocean`, `monochrome`, `dusk`, or `custom`, and
  `tokens` is a closed map of seven hex colors (`primary`, `background`, `card`,
  `muted`, `border`, `foreground`, `accent`). Tokens are always persisted so a
  saved palette renders deterministically even if a preset definition is later
  edited.
- Pure-ESM core at [`lib/site-theme/palette-core.mjs`](../../lib/site-theme/palette-core.mjs)
  owns the preset catalog and validation; the server fetcher and CSS-variable
  injector live in [`lib/site-theme/site-theme.ts`](../../lib/site-theme/site-theme.ts).
- `app/layout.tsx` injects an inline `<style>:root{ --primary: ...; ...}</style>`
  block in `<head>` for tenant-surface requests only (`source === "tenant-host"`
  or `"query-param"` for local dev). Platform routes on `www.ourechoes.org` and
  `/platform-admin/*` keep the default palette.
- Admin UI at `/admin/site-settings` (renamed from `/admin/homepage-settings`;
  the legacy route 307s to the new one) hosts both the existing memorial
  homepage settings and the new "Color palette" editor (preset cards, per-token
  color/hex inputs, live preview, contrast hint).
- Activity actions `site_theme_updated` / `site_theme_reset` record palette
  changes. Authorization mirrors other admin surfaces: Memorial Admin of the
  site, Platform Admin, or Platform Owner.

### Site Health Monitoring and Nudge Emails

- `public.site_activity_log` tracks site-scoped content changes (media uploads, messages,
  timeline events, settings updates, theme changes, publish state). Postgres triggers on
  `media`, `messages`, and `timeline_events` auto-insert rows; server-side actions for
  palette, memorial basics, and publish state also insert explicitly.
- A trigger on `site_activity_log` keeps `public.sites.last_admin_activity_at` current.
- `lib/site-health/completeness.ts` computes a 0-100 weighted completeness score across
  7 steps: hero image (20%), about text (15%), gallery photo (20%), user-added timeline
  event (15%), message/tribute (10%), color palette (5%), published state (15%).
- Platform-admin `/platform-admin/sites` surfaces health badges, last-activity timestamps,
  health-range/sort filters, and a "Send setup reminder" action (Resend email to the
  Memorial Admin). `sites.reminder_sent_at` gates re-sends to once per 7 days.
- RLS on `site_activity_log`: Platform Owner/Admin can SELECT; service_role has full access.

Related decision: [ADR-0023](../adr/0023-site-health-activity-and-reminder-workflow.md)

### Identity Model and Name Fields

- `Visitor` is now behavior-based only and no longer appears in `CanonicalRoleLabel` or
  members-management role selectors. Site membership rows are only rendered for users with
  an explicit `site_memberships` record.
- First contribution write paths now call `ensureContributorMembership` so authenticated
  users who post media/messages/comments are auto-promoted into a site-scoped `Contributor`
  membership when they do not already have one.
- `public.profiles` now stores `first_name` and `last_name`, with `full_name` maintained as a
  derived compatibility field. Auth and admin forms now capture first/last directly while
  existing display helpers preserve stable fallback behavior.

Related decision: [ADR-0024](../adr/0024-visitor-behavior-only-and-profile-name-split.md)

- **Custom domains** — implemented under **ECHO-20** ([ADR-0026](../adr/0026-custom-domains-and-peter-memorial-parity.md)); memorial admins manage domains in `/admin/site-settings` and platform operators govern all domains at `/platform-admin/domains`. Optional Peter parity fields (`about_image_url`, `about_poem_*`, `about_family_note`, `footer_tribute_line`) are supported in `memorial_basics`.

### Admin URL split and host routing

- The admin surface is split between **memorial scope** and **platform scope**:
  - `/admin/*` is the **Memorial Admin** shell. It runs on tenant hosts (`<slug>.ourechoes.org` in production; `<slug>.localhost:3000` in development). Authorization is `hasMemorialManagementRole(userId, siteId)` for the resolved tenant site, with Platform Owner/Platform Admin allowed as a fallback.
  - `/platform-admin/*` is the **Platform Admin** shell. It runs on the canonical platform host (`ourechoes.org` in production; `localhost:3000` in development). Authorization is `hasPlatformManagementRole(userId)`.
- Host routing (`lib/tenancy/host-routing.ts`) recognizes `*.localhost` as tenant subdomains in development and never redirects local hosts to the canonical production URL. The bare hosts `localhost`, `127.0.0.1`, and `::1` always resolve to platform scope.
- Layout-level redirects keep the surfaces ergonomic:
  - Platform admin loading `/admin` on the canonical host is redirected to `/platform-admin`.
  - Memorial-only users loading `/admin` on the canonical host see a friendly notice with subdomain links.
  - Platform admin loading `/platform-admin` on a tenant host is redirected back to `https://ourechoes.org/platform-admin`; non-platform users see a "no platform access" notice.

### Platform User Management and Password Reset

- Platform-scope `/platform-admin/admins` ("Manage Admins") is the canonical surface for Platform Owner / Platform Admin user administration. The legacy `/platform-admin/users` route now serves a redirect to `/platform-admin/admins`. (See [ADR-0018](../adr/0018-unified-manage-admins-screen.md).)
  - Single screen unifies platform-role lifecycle (Add / Suspend / Reinstate / Remove platform admin) and per-memorial-site membership management (Add / Change role / Remove on any memorial site, bypassing the per-memorial Memorial Admin authorization that scopes `/admin/members`).
  - Server-component listing reads `auth.admin.listUsers` joined with `profiles`, `platform_memberships`, and `site_memberships` via the service-role client; the service-role client is never exposed to the browser. The same page also loads the active `sites` catalog (with `memorialDisplayName` resolution) so the "Manage site memberships" dialog has a picker without an extra round-trip.
  - Cross-site mutations are issued through thin Server Actions in `app/platform-admin/admins/actions.ts` that wrap the existing pure-ESM helpers in `app/platform-admin/sites/site-membership-lifecycle.mjs` (`addSiteMemberWithDeps`, `changeSiteMemberRoleWithDeps`, `removeSiteMemberWithDeps`). Those helpers already authorize Platform Owner / Platform Admin (active, not suspended) and emit activity events with `details.initiatedBy = "platform"` so platform-driven and per-memorial changes stay distinguishable in `activity_logs`.
  - Each row exposes a dropdown menu with: Edit name, Manage site memberships, Set password, Make platform admin / Suspend / Reinstate / Remove platform admin (contextually shown), Delete user.
- `setUserPassword` enforces server-side authorization with `hasPlatformManagementRole` (no trust in client-supplied roles), validates 8–72 character passwords, calls `auth.admin.updateUserById`, and emits a `platform_admin_password_set` activity event with actor + target user ids only — plaintext passwords are never logged or persisted.
- Platform admin lifecycle (`addPlatformAdmin`, `suspendPlatformAdmin`, `reinstatePlatformAdmin`, `removePlatformAdmin`):
  - `platform_memberships.suspended_at` (Phase 11 migration) marks a row inactive; `hasPlatformManagementRole` and related authz helpers ignore suspended rows.
  - Server-side guards: callers cannot modify their own platform membership; the last active Platform Owner cannot be suspended or removed; only Platform Owners can manage other Platform Owners.
  - Adding by email creates the auth user with a temporary password if not present and surfaces it for one-time handoff in the dialog.
  - All actions emit `platform_admin_added` / `platform_admin_suspended` / `platform_admin_reinstated` / `platform_admin_removed` activity events with actor + target ids only.
- Self-password change uses `/auth/update-password`; `setUserPassword` rejects self-targeting.
- One-off Platform Admin provisioning is automated by `scripts/ops/provision-platform-admin.mjs`, with a Supabase Dashboard SQL fallback documented in [docs/ops/memorial-admin-handoff.md](../ops/memorial-admin-handoff.md).

## Site Lifecycle (Phase 12)

- `public.sites` carries dedicated lifecycle columns alongside `is_active` (which retains its
  directory-listing semantics):
  - `suspended_at`, `suspension_reason`, `suspended_by` — Platform Owner / Platform Admin can take a
    site offline without destroying data; reversible via Reinstate.
  - `deleted_at`, `scheduled_purge_at`, `deletion_requested_by` — two-phase delete. Phase 1 hides the
    site immediately; Phase 2 hard-purges the `sites` row and lets `ON DELETE CASCADE` remove every
    site-scoped table row. Storage objects in `memorial-media` are removed by the application using
    the service-role admin client before the row is deleted (paths derived from `media.file_url` and
    `media.thumbnail_url`).
- Phase 15 (ADR-0021) adds `published_at TIMESTAMPTZ NULL` to `public.sites`. NULL means draft /
  unpublished (admin-only); non-null means published. Lifecycle precedence is
  `deleted > suspended > unpublished > active`. Memorial Admins (and Platform Admins / Owners)
  toggle the state from a "Publish status" card on `/admin/site-setup`; visitors of an
  unpublished tenant host see a polite "memorial is being prepared" placeholder while admins see
  the full site plus a "Draft mode" banner with a "Publish now" CTA.
- Visibility is enforced at the database boundary by the `public.site_is_publicly_available(uuid)`
  RLS helper (`is_active && !suspended_at && !deleted_at && published_at IS NOT NULL`). Visitor SELECT policies on `sites`,
  `media`, `messages`, `comments`, `timeline_events`, `timeline_event_types`, `site_settings`, and
  `hearts` gate on this helper. Visitor INSERTs to `site_analytics` are blocked when
  the site is unavailable. Members and Platform Admins keep access via role-based branches.
- Application surfaces:
  - `/platform-admin/sites` shows status pills (Active / Suspended / Pending deletion) and a row-level
    kebab menu with Suspend / Reinstate / Soft delete / Cancel deletion / Purge now (typed-slug
    confirm).
  - `/admin/danger-zone` (Memorial Admin) provides Export all site data and
    Memorial-Admin-only Delete this memorial with a 3-step modal (warning → attestations → typed
    slug) plus a grace-period countdown and Cancel deletion button.
  - The `(main)` route layout renders a polite "memorial unavailable" page when a tenant host
    resolves to a suspended site and the viewer is not a Platform Admin or member; a deleted host
    triggers `notFound()`.
- Pure-ESM cores are split between `app/platform-admin/sites/site-lifecycle.mjs` (platform actions)
  and `app/admin/danger-zone/site-self-service.mjs` (Memorial Admin self-service + export prep).
  Cascade catalog and 7-day default grace period live in `lib/site-lifecycle/cascade.mjs`.
- Exports are served as a JSZip archive containing `manifest.json`, NDJSON files per exported table
  under `tables/`, and original media files under `media/`. The exported set is intentionally
  narrower than the cascade set (no activity logs, email logs, or analytics) to avoid
  leaking other users' data. Archives are uploaded to a private `site-exports` bucket and surfaced
  as a 1-hour signed URL. There is a 5 GiB sanity cap.
- Audit trail: every action emits one of `site_suspended`, `site_reinstated`, `site_soft_deleted`,
  `site_reinstated_from_delete`, `site_deletion_requested`, `site_deletion_canceled`,
  `site_data_exported`, `site_hard_purged`, `memorial_published`, `memorial_unpublished`.
  `activity_logs.site_id` was relaxed to nullable so the
  `site_hard_purged` row survives the cascade and remains queryable for platform forensics.
- Authorization matrix (server-side; UI affordances mirror these):
  | Action | Platform Owner | Platform Admin | Memorial Admin | Contributor |
  | ------ | :------------: | :------------: | :------------: | :---------: |
  | Suspend / Reinstate | yes | yes | no | no |
  | Soft delete (with grace) | yes | yes | yes (own site) | no |
  | Cancel deletion | yes | yes | yes (own site) | no |
  | Hard purge | yes | yes | no | no |
  | Export site data | yes | yes | yes (own site) | no |
- Follow-up: an automated cron / scheduled function to run `hardPurgeSiteWithDeps` when
  `scheduled_purge_at` elapses is not yet shipped. Today Platform Admins press Purge now manually.

## User Deletion and Per-Site Membership Management (Phase 13)

- Platform-admin **Delete user** at `/platform-admin/admins` is a two-step flow (warning with cascaded /
  preserved row counts → typed-email confirmation). Pure ESM core lives in
  `app/platform-admin/users/delete-user.mjs` and is wired through `actions.ts`. Authorization matrix:
  caller must be active Platform Owner / Platform Admin, may not self-delete, may not delete the
  last active Platform Owner, only a Platform Owner can delete another Platform Owner, and only a
  Platform Owner can delete an active Platform Admin (see [ADR-0014](../adr/0014-user-deletion-cascade-and-content-preservation.md)).
- **Cascade & content-preservation policy** (ADR-0014): `auth.users` delete cascades to `profiles`,
  `platform_memberships`, `site_memberships`, and `hearts`. `media.user_id`, `messages.user_id`, and
  `comments.user_id` are now `ON DELETE SET NULL` (and nullable) per migration
  `20260426180000_phase13_user_deletion_content_preservation.sql`, so memorial content authored by a
  deleted user is preserved with an anonymous author. `activity_logs` and `email_logs`
  retain their existing `SET NULL` semantics so audit trails survive.
- The activity log emits `user_deleted` with actor, target id+email, and the captured cascade /
  preservation counts collected before the delete.
- **Per-site membership management** lives at `/platform-admin/sites/[siteId]`. The page shows site
  basics + memberships grouped by Memorial Admin / Contributor with inline role-change selects, a
  remove button (with last-Admin protection), and an Add member form that creates an auth user with
  a temp password if the email is unknown (mirroring `addPlatformAdminWithDeps`). Pure ESM core:
  `app/platform-admin/sites/site-membership-lifecycle.mjs`. Activity actions:
  `memorial_member_added`, `memorial_member_role_changed`, `memorial_member_removed`,
  `memorial_member_unmoderated_set` (ADR-0019). Transfer ownership was retired together with the
  Memorial Owner role (ADR-0019). The All-memorials kebab now exposes "Manage members" alongside the
  Phase 12 lifecycle items.

## Memorial SEO, Privacy Modes & Trust & Safety (ECHO-42 & ECHO-45)

- **Dynamic OG Cards, Metadata, Sitemap & Robots (`ECHO-42`)**:
  - `lib/seo/memorial-metadata-core.mjs` + `lib/seo/memorial-metadata.ts` power `generateMetadata()` on `/`, `/about`, `/gallery`, `/messages`, and `/timeline`.
  - Published `public` and `unlisted` memorials render *"Celebrating the Life of [Name]"*, life dates, and a dynamic OpenGraph card (`app/api/og/route.tsx`). Draft, suspended, deleted, inactive, `passcode`, and `members_only` memorials fall back to privacy-safe generic `OurEchoes.org` metadata with `noindex, nofollow`.
  - New memorials default to non-indexed (`noindex`). Force-dynamic `app/sitemap.ts` includes marketing pages plus only available `public` memorials whose `Memorial Admin` opted in via `site_settings.search_indexing_enabled = 'true'`. `app/robots.ts` disallows `/admin/`, `/platform-admin/`, `/api/`, `/auth/`, and `/my-contributions`.
- **Memorial Privacy & Archive Modes (`ECHO-45`)**:
  - `public.sites` adds `access_mode` (`public`, `unlisted`, `passcode`, `members_only`), `access_passcode_hash`, `contributions_closed` (archive mode blocking new public contributions from non-members while allowing `Memorial Admin`, `is_family` members, `Platform Owner`, and `Platform Admin`), `backup_steward_email`, and `dispute_hold_*` (`20261124194000_echo45_46_privacy_reports_digests_quotas.sql`).
  - `lib/privacy/site-access-core.mjs` & `lib/privacy/site-access.ts` gate tenant layouts with an HttpOnly HMAC cookie for `passcode` sites (`PasscodeGateCard`) and deny non-members on `members_only` sites (backed by `site_is_publicly_available` excluding `members_only` and `can_view_site_public_content` allowing active non-suspended `contributor`s on published `members_only` sites). Admins manage settings from `PrivacyAccessCard` on `/admin/site-setup` / `/admin/site-settings`.
- **First-Party Intake, Moderation Shield, Primary Steward & Dispute Hold (`ECHO-45`)**:
  - `public.platform_reports` stores consent-independent abuse reports (`ReportConcernDialog` in `components/footer.tsx`), product feedback (`FeedbackDialog`), and `[Moderation Shield]` quarantines (`lib/moderation/content-shield.mjs`), reviewed by `Platform Owner` / `Platform Admin` at `/platform-admin/reports`.
  - `living_person_or_fake` reports and newly published sites (`<= 7 days`) reaching `>= 3` distinct reporters (de-duplicated by authenticated user ID or anonymous reporter fingerprint) auto-escalate as urgent and apply a Dispute Hold.
  - Primary Steward (`sites.created_by`) cannot be removed, demoted, or suspended by invited `Memorial Admin` co-admins (`app/admin/members/site-member-lifecycle.mjs`).
  - Platform Admins can place or release **Dispute Hold (Freeze Edits)** (`placeSiteDisputeHoldWithDeps` / `releaseSiteDisputeHoldWithDeps` in `app/platform-admin/sites/site-lifecycle.mjs`), keeping approved memories online while blocking `Memorial Admin` membership mutations, unpublishing, self-deletion, and privacy changes.
  - Legal pages (`/privacy-policy`, `/terms-of-service`, `/acceptable-use`) document Sequaint Labs as data controller/operator and provide `hello@ourechoes.org`.

Related decision: [ADR-0027](../adr/0027-memorial-seo-privacy-modes-and-trust-safety.md)

## Editorial UI, Pre-Auth Onboarding & Share Kit (ECHO-40, ECHO-41 & ECHO-43)

- **Marketing & Conversion (`ECHO-40`)**: `components/marketing/platform-landing-page.tsx`, `components/marketing/interactive-memorial-preview.tsx`, `/for-services`, `/our-story` cleanup, and `?from=<slug>` `<MemorialReturnBanner />` on `www.ourechoes.org`.
- **Onboarding, First-Run Setup & Share Kit (`ECHO-41`)**:
  - `/create` serves `<PreAuthCreateIntake />` before sign-in with auto-suggested slugs (`lib/create-flow/slug-suggestions.mjs`) and optional cropped portrait handoff; `createMemorialSiteAction` no longer inserts fake approved starter messages.
  - `/admin` and `/admin/site-setup` render `<GettingReadyChecklist />` (`computeSiteCompleteness`); `MemorialBasicsEditor` uses progressive `<details>` sections; **Preview as Visitor** uses the `oe_preview_visitor` cookie (`app/admin/actions/preview-visitor.ts`) to inspect public view without admin chrome.
  - Publishing opens `<ShareServiceKitModal />` with pre-written WhatsApp/Email copy, self-contained QR SVG/PNG exports (`lib/qr/qr-svg.mjs`), and a reusable HMAC-signed Family Invite link (`/join-family?token=...`, `lib/invites/family-invite-core.mjs`) granting `is_family = true` with version-based rotation.
- **Visual System & Contribution UX (`ECHO-43`)**: `Cormorant_Garamond` + `Plus_Jakarta_Sans` fonts, palette-aware `currentColor` botanical motifs with `show_botanical_motifs` toggle, crisp `data-surface="platform"` / stone admin chrome, cross-dissolve `AnimatedMemoryGrid` (`prefers-reduced-motion` safe), natural-aspect `GalleryGrid`, inline desktop nav + *My Memorials* switcher, and compose-first `/contribute` with 50MB video alignment, `.heic` conversion (`app/api/media/convert-heic/route.ts`), and client-side EXIF/GPS stripping (`lib/media/client-image-prep.ts`).
- **Accessible Typography Scale**: `app/globals.css` defines `@theme` font tokens scaled cleanly at `112.5%` (`18px` base on both desktop and mobile) with a `0.75rem` (`12px`) minimum label floor and `100%` heading scaling, converted off fixed `px` classes site-wide so layout spacing stays proportional while `app/layout.tsx` opts into OS text scaling via `<meta name="text-scale" content="scale" />`.

Related decision: [ADR-0028](../adr/0028-editorial-ui-refresh-onboarding-and-share-kit.md)

## Release and Deployment Governance

- **Promotion pipeline (`staging` → `main`)**: Feature and migration PRs target `staging`; Vercel Production (`www.ourechoes.org`) deploys only from `main`, which receives versioned Release PRs (`staging` → `main`) prepared with `scripts/ops/prepare-release.mjs` (`pnpm release:prepare <patch|minor|major|X.Y.Z> [--open-pr]`).
- **Automated CI & GitHub Releases**: `.github/workflows/ci.yml` runs unit tests (`pnpm test`) on PRs and pushes to `staging`/`main`, and blocks Release PRs into `main` if `package.json`'s SemVer `version` already has a `vX.Y.Z` tag. `.github/workflows/release-on-main.yml` tags new commits on `main` (`vX.Y.Z`) and creates the GitHub Release.
- **Internal Version Visibility**: `next.config.mjs` injects `NEXT_PUBLIC_APP_VERSION`, `NEXT_PUBLIC_GIT_COMMIT_SHA`, and `NEXT_PUBLIC_DEPLOY_ENV`; `lib/version/build-info.mjs` formats the badge shown exclusively inside `PlatformAdminSidebar` (`/platform-admin/*`) for `Platform Owner` and `Platform Admin` verification.

Related decision: [ADR-0029](../adr/0029-staging-to-main-release-versioning.md)

## Open-Source and Community Governance

- **License**: Published under GNU Affero General Public License v3.0 (`AGPL-3.0-only`, [`LICENSE`](../../LICENSE)), Copyright © 2026 Sequaint Labs B.V., surfaced on-site across `Why OurEchoes exists` (`lib/platform-settings/origin-story-core.mjs`, `OriginStoryModule`), `/our-story`, `/support`, `Plain terms`, `DignitySupportPrompt`, and `components/footer.tsx`.
- **Vulnerability Disclosure**: Private reporting for RLS, `family_only` media, auth, and upload-validation issues is documented in [`SECURITY.md`](../../SECURITY.md); contribution workflow targeting `staging` lives in [`CONTRIBUTING.md`](../../CONTRIBUTING.md).

Related decision: [ADR-0030](../adr/0030-open-source-licensing-and-repo-governance.md)

## Update Protocol

Use the lightest update that preserves context.

### Update this file when

- System boundaries, major modules, or data flow change.
- A new long-lived integration or platform dependency is introduced.
- An accepted ADR changes the architectural baseline.
- Canonical role terminology or permission boundaries change.

### Create an ADR when

- A decision is hard to reverse, high impact, or likely to be questioned later.
- Multiple reasonable options exist and trade-offs matter.
- You are setting or changing team-wide engineering policy.

### Append memory changelog when

- A meaningful decision is accepted, revised, or superseded.
- An incident, rollback, migration, or major implementation outcome occurs.
- Future agents would benefit from a dated one-line memory.

### Cross-link every meaningful change

For architecture-affecting changes:

1. Update this file and mention related ADR IDs.
2. Add or update ADR entries and link back to this file.
3. Add a memory entry with date and links to both.

Use relative links so navigation works in local editors and GitHub.