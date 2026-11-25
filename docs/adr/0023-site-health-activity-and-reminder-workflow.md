# ADR-0023: Site health activity log and setup reminder workflow

- Status: Accepted
- Date: 2026-04-28
- Deciders: Platform Owner
- Affected Roles: Platform Owner, Platform Admin, Memorial Admin, Contributor, Visitor
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

Canonical role vocabulary: `Platform Owner`, `Platform Admin`, `Memorial Admin`, `Contributor`, `Visitor`.

## Context

Platform operators needed a consistent way to detect stalled memorial setup progress across sites and send timely, non-spammy nudges to Memorial Admins. Prior to this change, there was no canonical activity ledger for "setup progress" actions and no shared readiness score to drive filtering/sorting in `/platform-admin/sites`.

## Decision

- Add `public.site_activity_log` as the canonical site-scoped activity stream for setup-relevant events, populated by DB triggers (`media`, `messages`, `timeline_events`) and explicit server action writes for memorial basics, publish state, and palette updates.
- Maintain `public.sites.last_admin_activity_at` from `site_activity_log` so site rows have a single, query-friendly activity freshness timestamp.
- Compute a weighted 0-100 completeness score in `lib/site-health/completeness.ts` and expose it in platform-admin sites tooling for filtering, sorting, and badge display.
- Add a "Send setup reminder" workflow that emails the current Memorial Admin via Resend, with resend throttling enforced by `sites.reminder_sent_at` (7-day minimum gap).

## Consequences

- Pros:
  - Platform admins can quickly identify inactive or incomplete memorial sites.
  - Reminder outreach is auditable and rate-limited instead of ad-hoc.
  - Completeness and activity logic are centralized and reusable for future reporting.
- Trade-offs:
  - Additional migration/triggers increase database surface area and operational complexity.
  - Weighted completeness is policy, not absolute truth; percentages may need periodic tuning.

## Alternatives Considered

- Keep health as front-end-only computed state from current tables.
  - Rejected: no durable event history and expensive/fragile query fan-out.
- Use cron-only heuristics without a dedicated activity table.
  - Rejected: would be opaque and hard to audit/debug per-site activity sources.
- Send reminders without throttle state.
  - Rejected: too easy to spam Memorial Admins and erode trust.

## Links

- Architecture section updated: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- ADR index entry: [docs/adr/README.md](README.md)
- Memory log entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
