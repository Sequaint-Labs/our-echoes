# ADR-0020: One-time EUR donation flow via Stripe Checkout

- Status: Accepted
- Date: 2026-04-26
- Deciders: OurEchoes.org maintainers
- Affected Roles: Visitor, Platform Admin, Platform Owner
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

Canonical role vocabulary: `Platform Owner`, `Platform Admin`, `Memorial Admin`, `Contributor`, `Visitor`.

## Context

Phase 14 of the multisite plan ships a real donation flow that funds the
platform. The schema, webhook plumbing, and a placeholder `/support` page
already existed but were stubs. We need a working flow that is dignity-first,
auditable, fraud-resistant, PII-respecting, and easy to extend later.

## Decision

- **Stripe Checkout (not Elements)** for the first cut. Stripe-hosted UI gives
  us SCA, Apple/Google Pay surfacing, and PCI scope reduction "for free", and
  matches our small surface area (a single platform-wide donation form on
  `/support`).
- **One-time payments only** (`mode: 'payment'`). Recurring/subscription donations
  are explicitly out of scope for this iteration.
- **EUR only** as the launch currency (`price_data.currency = 'eur'`). We pin a
  €1 minimum and a €50,000 maximum (`amount_cents` 100..5_000_000) to bound
  abuse and accidental zero-amount sessions.
- **Platform-only scope.** Every donation supports OurEchoes.org as a whole;
  the schema retains `site_id` (pinned to the platform fallback site) so we can
  introduce per-memorial routing later without a column change.
- **Idempotency strategy.** `donation_webhook_events` is the idempotency table
  (unique on `stripe_event_id`); the webhook route short-circuits on a prior
  `processed` row and otherwise drives the row through
  `received -> processing -> processed | retryable_error | non_retryable_error`.
  Receipts are upserted with `onConflict: donation_intent_id`, so re-delivery
  of the same `checkout.session.completed` event re-converges rather than
  duplicates.
- **Source of truth for the thank-you page is Stripe.** `/support/thanks`
  reads the Checkout Session via `stripe.checkout.sessions.retrieve` instead
  of waiting on our own DB write. The webhook only writes our internal state.
- **PII boundaries.** Donor email, name, and message live on
  `donation_intents` and `donation_receipts` (RLS: platform admins only). The
  `activity_logs` `donation_succeeded` event records `amount_cents`, `currency`,
  and `donation_intent_id` only — never donor email, name, or message — so
  broad activity queries cannot leak donor PII.
- **Failure-graceful env handling.** `/api/donations/create-session` and the
  webhook route both return HTTP 503 (with a clear log line) when
  `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` are unset, so a forgot-to-set
  env in a Vercel preview never crashes the build.

## Consequences

- Pros: small surface, low PCI scope, durable audit trail, idempotent webhook,
  privacy-respecting telemetry.
- Pros: schema is forward-compatible for per-site routing, multi-currency, and
  recurring donations.
- Trade-off: hosted Stripe Checkout means less visual control than Elements;
  acceptable for a donation surface that values trust signals over branding.
- Trade-off: thank-you page hits Stripe API on every render. Acceptable at
  donation volumes; can be cached behind a key keyed by session id later.

## Alternatives Considered

- **Stripe Elements / Payment Intents directly**: rejected for v1 because PCI
  scope and SCA handling cost more engineering than the value delivered.
- **Per-memorial routing in v1**: rejected; would require a memorial picker
  surface, ownership policy, and per-site Stripe accounts that we don't have.
- **Multi-currency**: rejected; EUR matches the audience and avoids FX UX in
  the first cut. Adding GBP/USD later is a small, additive change.
- **Storing donor PII in `activity_logs`**: rejected; activity logs are queried
  broadly and are not the right surface for donor identity.

## Links

- Architecture section updated: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- ADR index entry: [docs/adr/README.md](README.md)
- Memory log entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
- Migration: [supabase/migrations/20260427120000_phase14_donations_foundation.sql](../../supabase/migrations/20260427120000_phase14_donations_foundation.sql)
- Create-session route: [app/api/donations/create-session/route.ts](../../app/api/donations/create-session/route.ts)
- Webhook route: [app/api/stripe/webhooks/route.ts](../../app/api/stripe/webhooks/route.ts)
- Donate form: [app/(main)/support/donate-form.tsx](../../app/%28main%29/support/donate-form.tsx)
- Thanks page: [app/(main)/support/thanks/page.tsx](../../app/%28main%29/support/thanks/page.tsx)
