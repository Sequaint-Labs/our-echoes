# ADR-0006: PostHog Integration Foundation

- Status: Accepted
- Date: 2026-04-26
- Deciders: Platform Owner and Platform Admin delegates
- Recorded By: Codex 5.3 (agent)
- Affected Roles: Platform Owner, Platform Admin, Memorial Owner, Memorial Admin, Contributor, Visitor
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

## Context

The platform needed a unified analytics baseline covering both platform and memorial routes without hardcoding vendor secrets.
PostHog environment variables were already provisioned in Vercel, so the app required a minimal integration that is safe by default and easy to extend in later slices.

## Decision

We introduced a PostHog foundation with the following rules:
- Initialize PostHog only from `NEXT_PUBLIC_POSTHOG_KEY` and `NEXT_PUBLIC_POSTHOG_HOST`.
- Wire a root-level provider in `app/layout.tsx` so all app routes share analytics setup.
- Capture manual route-change `$pageview` events (minimal, non-invasive baseline).
- Add a structured event helper that can merge optional site context (`site_slug`, `site_id`) when known.
- Keep integration no-op when PostHog env vars are missing.

## Consequences

- Pros: immediate route-level analytics coverage across platform and memorial surfaces.
- Pros: no secrets in code and safe no-op behavior when analytics env vars are absent.
- Pros: helper abstraction enables consistent future event taxonomy and tenant-aware analytics properties.
- Trade-off: baseline currently focuses on pageviews and helper plumbing; feature-specific events are deferred to later slices.

## Alternatives Considered

- Keep GA-only analytics for now and defer PostHog.
  - Rejected: delays tenant-aware analytics design and event taxonomy standardization.
- Enable PostHog autocapture by default.
  - Rejected: higher event noise and less explicit governance for memorial UX telemetry.

## Links

- Architecture baseline: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- ADR index: [docs/adr/README.md](README.md)
- Memory log: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
- Provider wiring: [app/layout.tsx](../../app/layout.tsx)
- PostHog client helper: [lib/analytics/posthog-client.ts](../../lib/analytics/posthog-client.ts)
- Event helper: [lib/analytics/posthog-events.ts](../../lib/analytics/posthog-events.ts)
