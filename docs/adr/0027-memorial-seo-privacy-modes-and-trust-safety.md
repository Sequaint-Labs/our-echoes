# ADR-0027: Memorial SEO Privacy Defaults, Access Modes, and Trust & Safety Controls

- **Status**: Accepted
- **Date**: 2026-11-24
- **Author metadata**:
  - `actor_type`: `agent`
  - `actor_name`: `Antigravity`
  - `actor_version`: `Gemini`

## Context

Sharing a published memorial link on WhatsApp, iMessage, or Facebook previously showed generic `OurEchoes.org` metadata with no portrait or life dates, while search indexing had no sitemap, robots rules, or admin opt-in control. At the same time, opening self-serve memorials requires memorial-specific Trust & Safety protections: non-indexed defaults, flexible access modes (link-only, shared PIN, invited members only, archive mode), consent-independent first-party abuse/feedback reporting, an automated safety screen that keeps harmful troll payloads out of bereaved families' queues, Primary Steward protection against co-admin removal, a non-destructive Dispute Hold freeze, and EU GDPR/DSA legal disclosures.

## Decision

1. **Dynamic SEO & Privacy-Safe Metadata (`ECHO-42`)**:
   - Tenant routes (`/`, `/about`, `/gallery`, `/messages`, `/timeline`) call `buildMemorialMetadata` (`lib/seo/memorial-metadata-core.mjs` + `lib/seo/memorial-metadata.ts`), referencing dynamic OpenGraph social cards rendered by `app/api/og/route.tsx`.
   - Draft, suspended, deleted, inactive, `passcode`, and `members_only` memorials emit privacy-safe generic `OurEchoes.org` metadata with `noindex, nofollow` so names, dates, and portraits never leak via link unfurlers.
   - New memorials default to `noindex`; `app/sitemap.ts` exposes marketing routes plus only `public`, available memorials where `site_settings.search_indexing_enabled = 'true'`, while `app/robots.ts` blocks `/admin/`, `/platform-admin/`, `/api/`, `/auth/`, and `/my-contributions`.

2. **Memorial Privacy & Archive Modes (`ECHO-45`)**:
   - `public.sites` gains `access_mode` (`public`, `unlisted`, `passcode`, `members_only`), `access_passcode_hash` (`scrypt` salted hash), `contributions_closed` (archive mode blocking non-member public submissions while allowing `Memorial Admin`, family-flagged members, `Platform Owner`, and `Platform Admin`), `backup_steward_email`, and `dispute_hold_*` columns via migration `20261124194000_echo45_46_privacy_reports_digests_quotas.sql`.
   - `site_is_publicly_available` blocks direct anonymous PostgREST reads for `members_only` sites; `passcode` mode uses an HttpOnly HMAC cookie signed with `SITE_ACCESS_COOKIE_SECRET` (fallback `SUPABASE_SERVICE_ROLE_KEY`).

3. **First-Party Intake, Moderation Shield, Stewardship & Dispute Hold (`ECHO-45`)**:
   - Both `FeedbackDialog` and `ReportConcernDialog` (discreetly linked in `components/footer.tsx`) submit via `submitFeedbackOrReportAction` to `public.platform_reports`, completely independent of analytics cookie consent. `living_person_or_fake`, `shield_quarantine`, and newly published sites (`<= 7 days`) reaching `>= 3` distinct non-dismissed reporters escalate as urgent and automatically place a Dispute Hold.
   - `screenSubmissionContent` (`lib/moderation/content-shield.mjs`) runs post-submission on media, messages, and comments, auto-quarantining scam links, severe harassment/slurs, and script/SQLi payloads with `[Moderation Shield]` into urgent `platform_reports`, and hiding quarantined items from grieving `Memorial Admin` queues while surfacing them to `Platform Owner` / `Platform Admin` at `/platform-admin/reports`.
   - `sites.created_by` (Primary Steward) cannot be removed, demoted, or suspended by other `Memorial Admin` co-admins (overrideable by `Platform Owner` / `Platform Admin`).
   - **Dispute Hold (Freeze Edits)** (`placeSiteDisputeHoldWithDeps` / `releaseSiteDisputeHoldWithDeps`) keeps previously approved memorial memories online while freezing `Memorial Admin` membership changes, unpublishing, self-deletion, and privacy updates during next-of-kin verification.
   - Legal pages (`/privacy-policy`, `/terms-of-service`, `/acceptable-use`) name **Sequaint Labs** as data controller/operator and expose `privacy@ourechoes.org`, `trust@ourechoes.org`, and `legal@ourechoes.org` for GDPR and EU DSA notice-and-action compliance.

4. **ECHO-46 Scope Split**:
   - Migration `20261124194000_echo45_46_privacy_reports_digests_quotas.sql` provisions `sites.storage_quota_bytes` and `public.notification_digest_queue` upfront; runtime digest cron/batching, upload quota enforcement, scheduled purge cron, and `/platform-admin/sites` RPC consolidation are deferred to a dedicated `ECHO-46` follow-up.

## Consequences

- Shared memorials get rich portrait social cards without compromising unpublished, suspended, passcode-locked, or private memorials.
- Bereaved families do not see traumatic troll payloads directly in `/admin/moderation` and cannot accidentally or maliciously lock out the Primary Steward or erase content under review.
- Operators must apply migration `20261124194000_echo45_46_privacy_reports_digests_quotas.sql`, optionally configure `SITE_ACCESS_COOKIE_SECRET`, and ensure `privacy@ourechoes.org`, `trust@ourechoes.org`, and `legal@ourechoes.org` deliver to Sequaint Labs Trust & Safety.

## Links

- [Architecture](../architecture/ARCHITECTURE.md)
- [CHANGELOG](../memory/CHANGELOG.md)
- [Execution Plan](../plans/our-echoes-multisite-plan.md)
- [Migration](../../supabase/migrations/20261124194000_echo45_46_privacy_reports_digests_quotas.sql)
