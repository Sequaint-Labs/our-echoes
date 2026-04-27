# ADR-0012: Analytics with Google Consent Mode v2 (anonymous-before-consent)

- Status: Accepted
- Date: 2026-04-26
- Deciders: OurEchoes.org Platform Owner
- Affected Roles: Platform Owner, Platform Admin, Visitor
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

## Context

OurEchoes.org needs platform-level analytics to understand how families use the
service, debug reliability issues, and tune the dignity-first product surface,
without violating EU GDPR / ePrivacy expectations or trapping visitors in a
consent-walled experience.

Two analytics surfaces are in scope:

- **Google Analytics 4** (measurement id `G-VYVDZF3Q0M`) loaded through a
  **Google Tag Manager** container (`GTM-N88J8PK4`).
- **PostHog** (already integrated via ADR-0006) for product analytics.

Until now, PostHog initialized unconditionally and a direct `<GoogleAnalytics>`
script was loaded with no consent gating. That posture is incompatible with an
EU-first baseline.

## Decision

- Adopt **Google Consent Mode v2 with anonymous-before-consent defaults**:
  - `analytics_storage`, `ad_storage`, `ad_user_data`, `ad_personalization` all
    default to `denied`; `functionality_storage` and `security_storage` default
    to `granted`.
  - `url_passthrough` and `ads_data_redaction` are set to `true` so Google tags
    can fire cookieless, redacted pings before consent is granted (legitimate
    interest in platform reliability and abuse prevention).
  - The consent default snippet is emitted in `<head>` with `next/script`
    `strategy="beforeInteractive"`; the GTM loader runs `afterInteractive`; and
    a `<noscript>` GTM iframe sits at the top of `<body>`.
- Remove the direct `@next/third-parties` Google Analytics tag from the layout;
  GA4 is now owned by the GTM container.
- Run **PostHog in a fully anonymous mode pre-consent**:
  - `persistence: 'memory'`, `disable_persistence: true`,
    `disable_session_recording: true`, `disable_surveys: true`, no
    `posthog.identify()` call. No `ph_*` cookies are written before consent.
  - On consent grant we call `posthog.set_config({...})` followed by
    `posthog.opt_in_capturing()` rather than re-initializing the SDK, to avoid
    double-loading the script tag.
  - On consent withdrawal we call `posthog.opt_out_capturing()` and
    `posthog.reset()` to drop stored identifiers.
- Persist the user's choice in a first-party cookie `oe_consent` (`Path=/`,
  `Max-Age=180 days`, `SameSite=Lax`, `Secure` only in production) and mirror
  it to `localStorage` for offline reads. Re-prompt after 180 days or when the
  cookie schema version changes.
- Expose a "Cookie preferences" control in the site footer that re-opens the
  preferences dialog via a React context (`ConsentProvider`).

## Consequences

- Pros:
  - GDPR / ePrivacy aligned baseline: no analytics storage or identification
    before consent, granular toggles, easy withdrawal.
  - GA4 still receives anonymized signal pre-consent (cookieless pings) so
    reliability dashboards remain useful for visitors who do not interact with
    the banner.
  - Consent state is centralized in one provider, making it easy to gate any
    future analytics or marketing surface.
- Trade-offs:
  - Pre-consent PostHog data is in-memory only and is therefore lost on page
    reload, which slightly limits the usefulness of pre-consent product
    analytics. We accept this in exchange for never writing a PostHog cookie
    or persistent identifier without consent.
  - GTM is now a single point of failure for GA4 loading; misconfiguration in
    the container can blank GA4 entirely. Mitigated by hard-coding the
    container id and supporting an env-var override for staging/testing.

## Alternatives Considered

- **Block GA4 entirely until consent.** Rejected because Consent Mode v2
  cookieless pings provide useful aggregate reliability data while remaining
  GDPR-compatible.
- **Re-initialize PostHog on consent change.** Rejected because the SDK does
  not gracefully tolerate double `posthog.init` calls and would re-inject the
  script tag; `set_config` + `opt_in_capturing` covers the same surface area
  without that risk.
- **Server-side rendered banner gated on geo.** Rejected for v1 because we
  apply the EU-first baseline globally, which is also acceptable for non-EU
  visitors and avoids the operational complexity of geo lookup at the edge.

## Links

- Architecture section updated: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- ADR index entry: [docs/adr/README.md](README.md)
- Memory log entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
- Consent module: [lib/analytics/consent.ts](../../lib/analytics/consent.ts)
- Consent provider: [components/analytics/consent-provider.tsx](../../components/analytics/consent-provider.tsx)
- GTM bootstrap: [components/analytics/gtm.tsx](../../components/analytics/gtm.tsx)
- PostHog gating: [lib/analytics/posthog-client.ts](../../lib/analytics/posthog-client.ts)
- Privacy policy disclosure: [app/(main)/privacy-policy/page.tsx](../../app/%28main%29/privacy-policy/page.tsx)
