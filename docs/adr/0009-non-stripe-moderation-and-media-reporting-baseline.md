# ADR-0009: Non-Stripe Moderation and Media Reporting Baseline

- Status: Accepted
- Date: 2026-04-26
- Deciders: Platform Owner and Platform Admin delegates
- Recorded By: Codex 5.3 (agent)
- Affected Roles: Platform Owner, Platform Admin, Memorial Owner, Memorial Admin, Contributor, Visitor
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

## Context

While Stripe and live-domain tasks are paused, the roadmap still required non-payment progress:
- tighten platform-vs-memorial UX behavior at root and supporting surfaces,
- extend Phase 6/7 dignity-first support governance controls,
- begin Phase 9/10 moderation and media reporting value with testable admin workflows.

The project already had moderation actions and upload logging, but lacked a dedicated platform-level media reporting surface and explicit support-prompt placement governance.

## Decision

We implemented a non-Stripe baseline for moderation/reporting and support governance:
- Add platform-governed support prompt placement mode (`off`, `footer_only`, `footer_and_page`) in origin-story settings.
- Keep root and about surfaces platform-first when no memorial site is explicitly targeted.
- Add a dedicated platform admin media reporting route (`/admin/reporting/media`) with per-site and global upload/failure counts for selectable date windows.
- Polish moderation operations with direct policy/reporting/log navigation from moderation surfaces.
- Keep all changes within existing role boundaries:
  - Platform Owner/Platform Admin controls platform governance/reporting.
  - Memorial-scoped behavior remains site-bound with existing tenancy controls.

## Consequences

- Pros: Phase 6/7 now has concrete placement governance for support prompts without payment coupling.
- Pros: Phase 10 reporting now has a working admin surface for per-site/global upload and failure visibility.
- Pros: Phase 9 moderation UX now has clearer operator pathways to account queue, logs, reporting, and policy docs.
- Trade-off: storage-usage trend reporting remains count-based in this slice; byte-level storage trends are deferred.
- Trade-off: moderation evidence/appeal workflows remain incremental and not yet fully expanded.

## Alternatives Considered

- Keep support governance limited to visibility only (`off/light/full`) without placement controls.
  - Rejected: did not satisfy Phase 7 placement/frequency guidance depth.
- Add media reporting only to generic analytics cards.
  - Rejected: reduced discoverability and did not provide explicit per-site operational table view.
- Defer all reporting until Stripe phase resumed.
  - Rejected: conflicts with request to continue all non-Stripe roadmap work.

## Links

- Architecture baseline: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- ADR index: [docs/adr/README.md](README.md)
- Memory log: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
- Media reporting page: [app/admin/reporting/media/page.tsx](../../app/admin/reporting/media/page.tsx)
- Media reporting summary helpers: [lib/reporting/media-usage.mjs](../../lib/reporting/media-usage.mjs)
- Origin-story governance action: [app/admin/actions/origin-story.ts](../../app/admin/actions/origin-story.ts)
