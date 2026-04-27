---
name: Our Echoes Multisite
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
    status: in_progress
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
    status: in_progress
  - id: donation-architecture-and-admin
    content: Implement donation processing architecture, webhook reliability, receipts/records, and platform donation admin/reporting.
    status: pending
  - id: security-compliance-launch-gates
    content: Complete RLS/security verification matrix, donation compliance checks, and launch gates.
    status: pending
isProject: false
---

## In-Repo Execution Record
This file mirrors `/Users/bryannelson/.cursor/plans/our_echoes_multisite_09421bec.plan.md` and is the in-repo execution record. Keep this file updated as implementation progresses, especially the progress snapshot and checklist.

## Progress Snapshot
- Current phase: Phase 10 - Media reporting and moderation track (non-Stripe)
- Current status: In progress
- Last synced from external source: 2026-04-26
- Checklist:
  - [x] Phase 1 - Baseline clone and architecture foundation
  - [x] Phase 2 - Canonical domain and host routing
  - [x] Phase 3 - Tenant schema, role model, and strict RLS
  - [x] Phase 4 - Template-on-create onboarding and memorial editing
  - [x] Phase 5 - Themes and layout version governance
  - [ ] Phase 6 - Origin-story surfaces and content governance
  - [ ] Phase 7 - Donation UX/content guidelines
  - [ ] Phase 8 - Donation technical architecture and admin capabilities
  - [ ] Phase 9 - Policy/legal docs and moderation controls
  - [ ] Phase 10 - Media limits roadmap: Reporting Phase (now)
  - [ ] Phase 11 - Media limits roadmap: Enforcement Phase (later)
  - [ ] Phase 12 - Compliance, security, testing, and release gates

- Incremental update:
  - Security dependency remediation updated Next.js/PostCSS/Tailwind/Resend and scoped transitive overrides for patched lodash/PostCSS/svix resolution, with npm and pnpm audits returning zero vulnerabilities.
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

# ourechoes.org Multi-Site Migration Plan

## Locked first-class constraints
- **Baseline:** clone-and-adapt from `tanzo-labs/peter-nelson-memorial`.
- **Domains:** `ourechoes.org` is canonical; `ourechoes.com` (and `www`) redirects to `.org`.
- **Creation:** public self-serve at `name.ourechoes.org`.
- **Template-on-create:** every new site instantiates from a memorial template based on current design.
- **Sample data:** initialize editable sample/demo data for name, hero/profile image, dates, messages, timeline events, gallery/photos, and about content.
- **Admin UX:** each sample section in CMS is directly clickable to open upload/edit flow.
- **Roles:** Platform Owner, Platform Admin, Memorial Owner, Memorial Admin, Contributor, Visitor.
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
- Implement canonical host handling in `middleware.ts`:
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
  - Memorial Owner/Admin/Contributor: site-scoped control.
  - Visitor: published-content read-only.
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
  - assign creator as Memorial Owner,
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
