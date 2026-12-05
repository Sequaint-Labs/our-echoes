---
name: OurEchoes.org Multisite
overview: Clone-and-adapt `tanzo-labs/peter-nelson-memorial` into a secure multi-tenant platform on `ourechoes.org` with canonical domain routing, strict Supabase/Postgres RLS, template-based self-serve memorial creation, platform-governed themes/layout versions, a governed origin-story mission, and dignity-first voluntary donations.
todos:
  - id: clone-baseline
    content: Clone-and-adapt the source memorial app and lock visual/behavioral baseline parity.
    status: completed
  - id: routing-tenancy
    content: Implement canonical domain behavior and wildcard tenant routing.
    status: completed
  - id: tenant-schema-roles-rls
    content: Implement tenant schema, canonical role taxonomy, and deny-by-default RLS.
    status: completed
  - id: template-create-admin-edit
    content: Build template-on-create flow with sample data and click-to-edit/upload admin UX.
    status: completed
  - id: themes-layout-governance
    content: Implement platform-managed theme catalog and layout version opt-in migration with rollback.
    status: completed
  - id: origin-story-content-governance
    content: Implement origin-story surfaces and CMS/settings-backed copy controls for Platform Owner/Admin.
    status: completed
  - id: policy-moderation-governance
    content: Publish policy/legal docs and implement moderation plus suspension workflow/admin controls.
    status: in_progress
  - id: media-reporting-phase-now
    content: Implement platform-level media usage reporting (images/videos) for per-site/global insights.
    status: in_progress
  - id: media-enforcement-phase-later
    content: Implement configurable media upload/storage limits only after reporting evidence and threshold decisions.
    status: pending
  - id: donation-product-and-ux
    content: Implement no-ads voluntary donation model with dignity-first prompt strategy in platform and memorial contexts.
    status: completed
  - id: donation-architecture-and-admin
    content: Implement donation processing architecture, webhook reliability, receipts/records, and platform donation admin/reporting.
    status: completed
  - id: security-compliance-launch-gates
    content: Complete RLS/security verification matrix, donation compliance checks, and launch gates.
    status: pending
isProject: false
---

## In-Repo Execution Record
This file mirrors `/Users/bryannelson/.cursor/plans/our_echoes_multisite_09421bec.plan.md` and is the in-repo execution record. Keep this file updated as implementation progresses, especially the progress snapshot and checklist.

## Progress Snapshot
- Current phase: Phase 9/10 - Policy / moderation polish + media reporting
- Current status: Donations track complete; site health and identity-model refinements shipped; remaining work is Phase 9 policy/legal + Phase 10 reporting + Phase 12 compliance gates
- Last synced from external source: 2026-04-28
- Checklist:
  - [x] Phase 1 - Baseline clone and architecture foundation
  - [x] Phase 2 - Canonical domain and host routing (canonical platform host now `www.ourechoes.org`; outbound URLs go through `lib/env/site-origin.ts` per [ADR-0022](../adr/0022-canonical-host-is-www.md))
  - [x] Phase 3 - Tenant schema, role model, and strict RLS
  - [x] Phase 4 - Template-on-create onboarding and memorial editing
  - [x] Phase 5 - Themes and layout version governance
  - [x] Phase 6 - Origin-story surfaces and content governance ([ADR-0017](../adr/0017-origin-story-is-platform-global.md))
  - [x] Phase 7 - Donation UX/content guidelines (dignity-first prompts on `/support`, footer link, no blocking modals; [ADR-0020](../adr/0020-stripe-donation-flow.md))
  - [x] Phase 8 - Donation technical architecture and admin capabilities (Stripe Checkout intents + idempotent webhook + refunds end-to-end + `/platform-admin/donations` funnel dashboard with net-of-refunds totals)
  - [x] Phase 9 - Policy/legal docs and moderation controls (completed in ECHO-45: Sequaint Labs GDPR/DSA updates on legal pages, first-party `/platform-admin/reports` queue, Moderation Shield, Primary Steward protection, Dispute Hold)
  - [x] Phase 9a - Memorial SEO & Privacy Controls (completed in ECHO-42 & ECHO-45: dynamic OG cards, privacy-safe generic metadata for draft/suspended/passcode/members_only sites, default `noindex`, `robots.ts` & opt-in `sitemap.ts`, access modes + archive mode; [ADR-0027](../adr/0027-memorial-seo-privacy-modes-and-trust-safety.md))
  - [ ] Phase 10 - Media limits roadmap: Reporting Phase (now)
  - [ ] Phase 11 - Media limits roadmap: Enforcement Phase (later; `sites.storage_quota_bytes` provisioned in ECHO-45/46 migration, runtime enforcement + digest cron + `/platform-admin/sites` RPC tracked in ECHO-46)
  - [ ] Phase 12 - Compliance, security, testing, and release gates
  - [x] Phase 12a - Site lifecycle: suspend / soft-delete / hard-purge / owner export ([ADR-0013](../adr/0013-site-lifecycle-suspend-delete-export.md)). Follow-up: automated cron for hard-purge once `scheduled_purge_at` elapses.
  - [x] Phase 13 - Platform-admin user deletion + per-site membership management ([ADR-0014](../adr/0014-user-deletion-cascade-and-content-preservation.md)). FK relax to SET NULL on `media`/`messages`/`comments.user_id` preserves authored content; new `[siteId]/page.tsx` exposes add/role-change/remove/transfer with last-Owner protection.
  - [x] Phase 15 - Memorial publish/unpublish (draft mode) ([ADR-0021](../adr/0021-memorial-publish-unpublish.md)). Adds `published_at TIMESTAMPTZ NULL` to `public.sites`, extends lifecycle precedence to `deleted > suspended > unpublished > active`, and surfaces a Publish status card on `/admin/site-setup`. Visitors of an unpublished tenant see a "memorial is being prepared" placeholder; admins keep access with a "Draft mode" banner.
  - [x] Role consolidation and per-site moderation flags - collapsed `Memorial Owner` into `Memorial Admin`; added `site_memberships.is_unmoderated`, `site_memberships.is_family`, and `site_memberships.suspended_at` flags; submission auto-approval is computed centrally in `lib/contribution-status.ts`. ([ADR-0019](../adr/0019-collapse-memorial-owner-into-admin-and-add-unmoderated-flag.md))
  - [x] Brand surface (EchoesMark) - canonical brand mark + favicon rolled out across public header/footer, login card, and both admin sidebars; `/admin/site-setup` trimmed to header + Memorial Basics editor.
  - [x] Editorial UI overhaul, onboarding & share kit (ECHO-40 / ECHO-41 / ECHO-43) - 7-section `www.ourechoes.org` landing page + `/for-services`, unauth pre-auth create intake + portrait carryover + Share & Service Kit QR/Family Invite modal, visual system refresh (`Cormorant Garamond` + `Plus Jakarta Sans`), compose-first `/contribute` with HEIC conversion & EXIF GPS stripping ([ADR-0028](../adr/0028-editorial-ui-refresh-onboarding-and-share-kit.md)). Promoted in `v0.2.0` under `staging` → `main` release governance ([ADR-0029](../adr/0029-staging-to-main-release-versioning.md)).
  - [x] Custom domains for memorial sites - implemented under [ECHO-20](https://linear.app/sequaint-labs/issue/ECHO-20/custom-domains-let-memorial-owners-connect-their-own-domain-to-their) ([ADR-0026](../adr/0026-custom-domains-and-peter-memorial-parity.md)): `public.site_domains`, Vercel Domains API provisioning, `proxy.ts` custom-domain resolution + primary redirect, `/auth/handoff`, `/admin/site-settings` editor, and `/platform-admin/domains`.
  - [x] Peter Nelson memorial migration (`ECHO-44`) - feature parity (`about_image_url`, `about_poem_*`, `about_family_note`, `footer_tribute_line`), idempotent cross-Supabase migration script (`scripts/ops/migrate-peter-memorial.mjs`), and cutover runbook (`docs/ops/peter-memorial-migration.md`) completed: `peter.tudhopenelson.com` is now live on `our-echoes` as `is_primary = true` (`peter.ourechoes.org` redirects `308` on public pages), with the legacy Supabase project and `peter-nelson-memorial` Vercel project retained read-only during the soak window.

- Incremental update:
  - Phase 5 core wiring now includes active theme resolution in app layout and site-level assignment/pinning controls in memorial setup.
  - Phase 6 MVP now includes homepage origin module, dedicated `/our-story` route, create-flow mission reference, and platform-governed origin-story copy/visibility settings.
  - Phase 5 layout/version governance now includes catalog + site assignment state + one-step rollback controls with migration audit rows.
  - Phase 6/7 integration now includes donation-visibility-driven support prompt surfaces (`footer` + `/support`) using dignity-first, non-intrusive copy scaffolding.
  - Platform root scope now renders a generic template-first landing experience; memorial-specific content is shown only with explicit site targeting (`?site=<slug>` or tenant host).
  - Origin-story governance now includes support prompt placement mode controls (`off`, `footer_only`, `footer_and_page`) for platform-managed surface tuning.
  - Phase 9 moderation polish now adds direct links from moderation to policy docs, account moderation queue, logs, and media reporting.
  - Phase 10 now has a platform admin media reporting surface at `/admin/reporting/media` with per-site/global photo, video, and upload-failure counts by date window.
  - Create memorial onboarding now starts pre-auth with a note from Bryan and memorial-person intake, then carries draft details through auth into post-auth setup.
  - Auth callback continuation now uses a short-lived redirect cookie to keep callback URLs stable while preserving post-auth destination paths.
  - Memorial Basics editor on `/admin/site-setup` now lets Memorial Admins (and Platform Admins) update name, relation, pronouns, dates, hero image, and about summary post-creation; hero uploads go directly to `MEMORIAL_MEDIA_BUCKET` from the browser and only changed `site_settings` keys are upserted (logged as `memorial_basics_updated`).
  - [x] Site health telemetry and reminder workflow shipped: `site_activity_log` + `sites.last_admin_activity_at`/`sites.reminder_sent_at`, weighted completeness score, and platform-admin site health badges/filters with a 7-day-gated reminder email action. ([ADR-0023](../adr/0023-site-health-activity-and-reminder-workflow.md))
  - [x] Identity model refinements shipped: `Visitor` is behavior-only (not a managed membership role), first contribution auto-creates `Contributor` membership, and profiles now store `first_name`/`last_name` with `full_name` compatibility. ([ADR-0024](../adr/0024-visitor-behavior-only-and-profile-name-split.md))
  - [x] Memorial homepage and About page are now fully data-driven — all hardcoded "Peter Nelson" template content removed from `app/(main)/page.tsx` and `app/(main)/about/page.tsx`; new editable `site_settings` keys `hero_quote`, `about_intro`, `about_body`, `about_service_details` exposed in the Memorial Basics editor; legacy MacArthur poem block and "Beloved Family" hardcoded names dropped (sites that want a poem can put it in `about_body`).
  - [x] Timeline site-scoping bug fix - every read and mutation in `app/admin/timeline/**`, `app/(main)/timeline/page.tsx`, `lib/timeline-event-types.server.ts`, and `components/admin/timeline-event-types-editor.tsx` now requires and applies `.eq("site_id", ...)` against the site resolved by `resolveCurrentSite()`; admin page is now a server wrapper that passes `siteId` to the new `timeline-editor-client.tsx`. Reseed via idempotent `scripts/ops/reseed-timeline-event-types.mjs` (no-op when defaults already present).
  - [x] Multisite readiness audit completed; new sites render blank/data-driven; outstanding items below.
  - [x] Donations reporting now supports per-donation internal `is_test` flags on both `donation_intents` and `donation_receipts`; `/platform-admin/donations` can toggle the flag per started/succeeded row, defaults KPI/funnel totals to exclude test donations, and offers a "Show test donations" filter for operator audits.
  - [x] ECHO-39 P0 security, RLS, privacy, and auth hardening ([ADR-0025](../adr/0025-p0-rls-family-privacy-and-auth-hardening.md)): membership-first contributor writes + SQL `can_auto_approve_content` status guard, strict `family_only` RLS + private `memorial-family-media` bucket with signed URLs, `public.profiles.email` column lockdown, Memorial Admin password-reset/cross-site-rename removal, authenticated & HTML-escaped notification dispatch with tenant URLs, paginated user lookups, rate limiting + Cloudflare Turnstile on instant signup & `/create`, and email-link verification gate before publishing. Operator action: apply migration `20261124193000_echo39_p0_security_and_rls_fixes.sql` (`supabase db push`) and configure `TURNSTILE_SECRET_KEY` / `NEXT_PUBLIC_TURNSTILE_SITE_KEY` in Vercel.
    - [ ] (minor) `app/create/layout.tsx` does not redirect tenant hosts back to canonical for `/create`. Submissions still work, but a guarded redirect would be cleaner.
    - [ ] (minor) `tests/timeline-site-scoping.test.mjs` "only inserts missing types (idempotent)" expectation still hardcoded to `["death", "milestone"]` from the era when `DEFAULT_TIMELINE_TYPES` had 3 entries; defaults now expose 12. Pre-existing test drift, not a runtime issue.
    - [ ] (nit) `lib/email.ts` `FROM_EMAIL` / `SITE_NAME` now read from `RESEND_FROM_EMAIL` / `NEXT_PUBLIC_SITE_NAME` envs with OurEchoes defaults. Confirm `.env`/Vercel envs are populated to avoid the OurEchoes default appearing in tenant transactional emails.

# ourechoes.org Multi-Site Migration Plan

## Locked first-class constraints
- **Baseline:** clone-and-adapt from `tanzo-labs/peter-nelson-memorial`.
- **Domains:** `ourechoes.org` is canonical; `ourechoes.com` (and `www`) redirects to `.org`.
- **Creation:** public self-serve at `name.ourechoes.org`.
- **Template-on-create:** every new site instantiates from a memorial template based on current design.
- **Sample data:** initialize editable sample/demo data for name, hero/profile image, dates, messages, timeline events, gallery/photos, and about content.
- **Admin UX:** each sample section in CMS is directly clickable to open upload/edit flow.
- **Roles:** Platform Owner, Platform Admin, Memorial Admin, Contributor, Visitor (behavior-only public viewer; not a stored role).
- **RLS:** strict deny-by-default Supabase/Postgres RLS on every exposed table.
- **Design governance:** platform-managed theme catalog and layout/design versions; site migration is opt-in with rollback.
- **Service positioning:** free forever, or as long as Platform Owner can sustain it.
- **Policy:** no advertising.
- **Funding model:** voluntary donations only, with respectful platform + memorial donation experiences.
- **Origin story requirement:** OurEchoes.org was created by Bryan Nelson after his father passed on 24 March 2026; Bryan created `peter.tudhopenelson.com` in his memory; mission is to provide a free, simple way for anyone to celebrate memories of departed loved ones, in Peter's memory.
- **Media limits roadmap:** Reporting Phase (now) tracks usage and failures; Enforcement Phase (later) adds upload/storage limits after observing real usage.
- **Policy/legal baseline:** publish Acceptable Use/Community Policy, Privacy Policy, and Terms/Service Policy; abuse of the system is not tolerated and violators may be suspended immediately.

## Product principles and non-functional constraints
- Dignity-first memorial experience: non-exploitative language, no urgency manipulation, no dark patterns.
- Donations are supportive, optional, and secondary to memorial content.
- Security-first tenancy boundaries: all tenant data access must be site-scoped and auditable.
- Privacy minimization: collect only minimum donor/account data needed for receipts, reconciliation, and anti-fraud basics.
- Reliability targets: donation events, webhook processing, and receipt issuance must be idempotent and replay-safe.
- Media telemetry and reporting must be privacy-safe with minimal retention, favoring aggregated metrics over long-lived raw payloads.
- Policy stance: abusive behavior is not tolerated; enforcement includes immediate suspension controls with auditability.

### Origin Story and Mission (brand voice)
- **Origin:** OurEchoes.org was created by Bryan Nelson after his father passed on 24 March 2026.
- **Memorial precedent:** Bryan created `peter.tudhopenelson.com` in his memory.
- **Mission:** provide a free, simple way for anyone to celebrate memories of departed loved ones, in Peter's memory.
- **Tone constraints:** respectful, non-exploitative, and never emotionally manipulative.
- **Visibility controls:** origin-story references can be configured per surface (off/light/full) when needed.

## Governance checkpoint (mandatory in every phase)
1. Update architecture source-of-truth docs (`docs/architecture/ARCHITECTURE.md` or equivalent).
2. Create/update ADR(s) for major decisions and update ADR index.
3. Append dated memory entry in `docs/memory/CHANGELOG.md`.
4. For donation-related changes, include explicit rationale for dignity, transparency, and no-ads alignment.
5. For origin-story changes, include rationale for respectful tone, mission consistency, and visibility-setting defaults.
6. For policy/moderation changes, document suspension criteria/workflow updates and rationale.
7. For media-limits decisions, document reporting evidence, threshold rationale, and rollout safety in ADR + memory.

## Phase 1 - Baseline clone and architecture foundation
- Import source app into `our-echoes`; preserve baseline UI/UX parity.
- Document current single-site assumptions and migration boundaries.
- Define platform-surface vs memorial-surface routing and ownership.
- Governance checkpoint: required.

## Phase 2 - Canonical domain and host routing
- Implement canonical host handling in `proxy.ts` (Next.js 16; renamed from `middleware.ts`):
  - `ourechoes.org`/`www.ourechoes.org` -> platform.
  - `ourechoes.com`/`www.ourechoes.com` -> permanent redirect to `.org`.
  - `*.ourechoes.org` -> tenant routes.
- Add tenant resolver/context utilities and reserved/invalid slug handling.
- Governance checkpoint: required.

## Phase 3 - Tenant schema, role model, and strict RLS
- Add tenant tables (`sites`, `site_memberships`, `platform_memberships`) and role enums.
- Add `site_id` to all tenant-scoped content tables.
- Apply strict role mapping:
  - Platform Owner/Admin: global control.
  - Memorial Admin/Contributor: site-scoped control.
  - Visitor: published-content read-only behavior, not a stored role.
- **RLS implementation requirements:**
  - Enable RLS on every exposed table (especially `public` schema).
  - Deny-by-default posture (no broad allow policies).
  - Policies always constrained by `site_id` and role membership.
  - No authorization dependence on mutable `user_metadata`.
  - Service-role keys used only in trusted server paths (never client code).
  - Views/functions security:
    - use `security_invoker` for views where appropriate,
    - avoid `security definer` in exposed schemas unless narrowly constrained and reviewed.
- Governance checkpoint: required.

## Phase 4 - Template-on-create onboarding and memorial editing
- Build self-serve create flow (`app/create`) with slug validation + availability.
- On success:
  - create site at `name.ourechoes.org`,
  - assign creator as Memorial Admin,
  - instantiate site template from current design,
  - seed editable sample/demo content for key memorial fields.
- Build memorial admin starter dashboard where each seeded section is clickable and opens direct upload/edit flow.
- Governance checkpoint: required.

## Phase 5 - Themes and layout version governance
- Implement platform-managed theme catalog (publish/retire + site assignment).
- Implement platform-managed layout/design version catalog.
- Existing sites remain pinned by default; memorial admins opt in to migration.
- Provide migration preview and rollback path with per-site migration audit log.
- Governance checkpoint: required.

## Phase 6 - Origin-story surfaces and content governance
- Add mission/origin module to platform homepage with link to dedicated `Our Story` page.
- Build dedicated `Our Story` page with full origin narrative and mission framing.
- Add lightweight references in onboarding and donation messaging (short optional copy, never blocking).
- Implement CMS/settings-backed content blocks so Platform Owner/Admin can update origin-story copy without code changes.
- Add per-surface visibility controls for origin-story copy (off/light/full) to keep memorial UX respectful.
- Governance checkpoint: required.

## Phase 7 - Donation UX/content guidelines (platform + memorial)
- Donation prompts must be non-intrusive, dignity-first, and never exploitative.
- Placement strategy:
  - platform context: optional support sections in footer/settings/about-support pages,
  - memorial context: low-emphasis support option in admin-managed memorial support block.
- Frequency caps:
  - no blocking modals by default,
  - cap repeated prompt exposures per session/user,
  - never interrupt core memorial tasks (viewing tributes, editing key memorial content).
- Messaging requirements:
  - explicit "voluntary support,"
  - clear no-ads policy,
  - optional lightweight mission/origin reference linking to `Our Story`,
  - clear statement that core service remains free while sustainable.
- Governance checkpoint: required.

## Phase 8 - Donation technical architecture and admin capabilities
- Build provider abstraction layer (`lib/donations/provider.ts`) for gateway portability.
- Implement trusted server donation flows:
  - create intent/session on server only,
  - webhook ingest endpoint with signature verification,
  - idempotent event processing + retries/dead-letter handling.
- Persist records for:
  - donation intents, outcomes, receipts, reconciliation status, webhook events, retry attempts.
- Minimal-PII model:
  - store only required payer/contact metadata for receipts/compliance; redact optional fields.
- Platform admin capabilities:
  - global donation enable/disable,
  - campaign/support text management,
  - placement/frequency settings,
  - donation reporting dashboard (totals, trends, failure states, reconciliation status).
- Add platform content-governance admin controls:
  - edit/publish origin-story copy blocks,
  - preview copy placement on homepage/Our Story/onboarding/donation surfaces,
  - configure per-surface visibility defaults.
- Governance checkpoint: required.

## Phase 9 - Policy/legal docs and moderation controls
- Publish and version policy/legal documents:
  - Acceptable Use / Community Policy,
  - Privacy Policy,
  - Terms/Service Policy (or equivalent platform terms).
- Include explicit policy language: abuse of the system will not be tolerated and violators may be suspended immediately.
- Implement moderation/suspension workflow:
  - intake/report queue,
  - review and evidence notes,
  - suspend/reactivate actions with reason codes and timestamps,
  - optional appeal tracking/status.
- Add Platform Admin moderation controls and audit views aligned with role taxonomy and RLS boundaries.
- Governance checkpoint: required.

## Phase 10 - Media limits roadmap: Reporting Phase (now)
- Add telemetry/data model for media reporting with privacy-safe retention defaults.
- Track per-site and global metrics for:
  - image uploads and video uploads,
  - storage consumption,
  - upload failures.
- Build Platform Admin reporting surfaces for trend and outlier visibility.
- Define retention guidance: aggregate-first reporting with minimal raw-event retention windows.
- Governance checkpoint: required.

## Phase 11 - Media limits roadmap: Enforcement Phase (later)
- Use observed reporting data to define thresholds and limit policies before enforcement.
- Implement configurable limits (disabled by default until approved):
  - upload size limits,
  - upload count limits,
  - video duration limits,
  - per-site storage quotas.
- Add phased rollout controls, overrides, and communication templates for affected memorial admins.
- Governance checkpoint: required.

## Phase 12 - Compliance, security, testing, and release gates
- Compliance/security requirements:
  - basic anti-fraud checks (rate limits, anomaly flags, duplicate/abuse detection),
  - immutable donation audit trail,
  - privacy notices and transparent donor messaging,
  - documented data retention and access policy,
  - policy/legal document publication and moderation runbook availability.
- Required test matrix:
  - RLS positive/negative policy matrix,
  - cross-tenant access denial tests,
  - privilege-escalation negative tests,
  - service-role boundary tests,
  - template instantiation + click-to-edit/upload tests,
  - donation intent/webhook/receipt success + failure/retry tests,
  - origin-story rendering tests (homepage, Our Story, onboarding, donation surfaces),
  - origin-story admin update + visibility control tests,
  - tone/consistency checks for respectful, non-exploitative copy guidance,
  - moderation action authorization + suspension workflow tests,
  - media reporting correctness tests (per-site/global metrics and failure counts).
- Required launch-gate commands/checks:
  - `pnpm test tests/security/rls-policy-matrix.test.ts`
  - `pnpm test tests/security/cross-tenant-negative.test.ts`
  - `pnpm test tests/security/privilege-escalation-negative.test.ts`
  - `pnpm test tests/e2e/template-create-and-edit.spec.ts`
  - `pnpm test tests/donations/donation-webhook-retry.spec.ts`
  - `pnpm test tests/content/origin-story-governance.spec.ts`
  - `pnpm test tests/moderation/suspension-workflow.spec.ts`
  - `pnpm test tests/reporting/media-usage-reporting.spec.ts`
  - `pnpm lint && pnpm build`
  - complete security + donation transparency + mission-tone + policy/moderation sign-off in release checklist docs.
- Governance checkpoint: required.

## Follow-ups / Backlog

- **User-delete render audit** (added 2026-04-26): grep `media`/`messages`/`comments` rendering paths for callers that assume `user_id` is non-null (post-Phase-13 they may be null). Add a "Deleted user" display fallback wherever an author chip/avatar/name is shown, and confirm RLS policies on those tables tolerate `user_id IS NULL` for read paths.
- **Optional: revisit Platform-Admin → Platform-Admin deletion**: ADR-0014 currently requires Platform Owner for any active Platform Admin delete. If operators hit friction, reintroduce a memorial-owner-tally guard or a peer-approval flow.
- **Analytics & consent end-to-end audit** (added 2026-04-26): once site is in production traffic, do a thorough sweep of all three providers and confirm settings, retention, and consent gating behave as designed.
  - **GA4** (`G-VYVDZF3Q0M`): verify property data retention is set to the longest allowed (14 months for standard properties), Google Signals state, IP anonymization (implicit under Consent Mode v2 — confirm), data sharing toggles, internal-traffic filter for office IPs, cross-domain tracking config (canonical + tenant subdomains under `*.ourechoes.org`), event-level PII scrub (no email/full_name in event params), DebugView shows expected events from staging, real-time view shows traffic, conversions list reflects what we actually want to count, and audiences don't accidentally key on PII.
  - **GTM** (`GTM-N88J8PK4`): verify Consent Mode default tag fires on Consent Initialization (denied by default for ad/analytics storage), Google tag fires on Initialization with consent overview enabled, no rogue tags shipping data without consent checks, Preview/Tag Assistant clean run on canonical + tenant host, container version history is sane (no orphaned drafts), and workspace permissions are restricted to platform owners.
  - **PostHog**: confirm pre-consent traffic produces zero `ph_*` cookies / localStorage entries (memory-only mode), `set_config` flips persistence on opt-in, `opt_out_capturing()` + `reset()` runs cleanly on revoke, project-level autocapture rules don't leak PII selectors, session recording is OFF or masked appropriately, feature flags don't bypass consent, EU data residency selected, retention policy set, team access restricted to platform owners.
  - **Cross-cutting**: consent banner appearance on first visit, persistence across reload via `oe_consent` cookie, footer "Cookie preferences" reopen flow, privacy policy disclosures match what the code actually loads, `gcs=G100` (denied) vs `gcs=G111` (granted) seen in network tab as expected.

## Execution order
1. Baseline clone.
2. Canonical routing.
3. Tenant schema/roles/strict RLS.
4. Template-based self-serve creation + click-to-edit admin UX.
5. Themes/layout version governance.
6. Origin-story surfaces + content governance.
7. Donation UX + donation architecture/admin.
8. Policy/legal docs + moderation controls.
9. Media limits Reporting Phase (now).
10. Compliance/security matrix + launch gates.
11. Media limits Enforcement Phase (later, post-usage evidence).
