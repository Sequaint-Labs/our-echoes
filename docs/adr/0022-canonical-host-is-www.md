# ADR-0022: Canonical platform host is `www.ourechoes.org`

- Status: Accepted
- Date: 2026-04-26
- Deciders: Platform Owner
- Affected Roles: Platform Owner, Platform Admin (operational only)
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

## Context

Vercel/DNS is configured so the bare apex `https://ourechoes.org/*` 307s to
`https://www.ourechoes.org/*`. That redirect is invisible to humans, but
several integrations we depend on do **not** follow redirects when calling
into our origin:

- Stripe webhooks (`POST /api/stripe/webhooks`) — a 307 is logged as a failed
  delivery. Two `checkout.session.completed` events were missed in production
  before the live webhook URL was repointed at the www host.
- OAuth / magic-link callbacks where the provider does a server-to-server
  POST.
- Any hand-rolled `fetch()` with `redirect: 'manual'` or `redirect: 'error'`.

For these consumers, the apex form is effectively a broken endpoint. Hardcoded
`https://ourechoes.org` literals scattered through the codebase made it easy
for new code to inadvertently re-introduce that footgun.

## Decision

- `www.ourechoes.org` is the **canonical platform host**. All outbound
  absolute URLs that point at the platform shell must use the www host (or
  the request's actual origin if known).
- `ourechoes.org` (apex) is retained only as a redirect source. It still
  resolves as a platform host inside `lib/tenancy/host-routing.ts` so existing
  visitors are not stranded, but every redirect target our own code emits is
  rewritten to `https://www.ourechoes.org/...` to avoid the apex->www 307
  hop.
- Tenant subdomains (`<slug>.ourechoes.org`) are unchanged. They are
  constructed against the bare apex by design and are not affected by the
  www canonicalization.
- Code that needs an absolute platform origin must go through
  `lib/env/site-origin.ts` (`getSiteOrigin()` / `getSiteHost()`). The helper
  resolves in this order: `NEXT_PUBLIC_SITE_ORIGIN` → `NEXT_PUBLIC_SITE_URL` →
  `https://${VERCEL_URL}` (preview deployments) → `http://localhost:3000`
  (non-production fallback) → `https://www.ourechoes.org` (production
  default).
- `NEXT_PUBLIC_SITE_ORIGIN=https://www.ourechoes.org` is set on the Vercel
  Production environment so the helper has an explicit, auditable value.

## Consequences

- Pros:
  - Stripe webhooks, OAuth callbacks, and any other no-follow-redirect
    consumer hit the right origin on the first request — no more silent 307
    deliveries.
  - One audited choke point (`lib/env/site-origin.ts`) for "what is our
    public origin?" instead of N hardcoded literals.
  - Preview deployments automatically use `VERCEL_URL` without per-deploy env
    edits.
- Trade-off:
  - One additional env var (`NEXT_PUBLIC_SITE_ORIGIN`) to keep aligned across
    environments. The helper falls back gracefully if it's unset, so this is
    a soft requirement.
  - Existing `NEXT_PUBLIC_SITE_URL` consumers and the new helper coexist
    until callers are migrated; the helper honors `NEXT_PUBLIC_SITE_URL` as a
    fallback so we don't have to do the migration in lock-step.

## Alternatives Considered

- **Make the apex serve directly instead of redirecting.** Rejected: keeping
  a single canonical host (vs. two equally-canonical hosts) is simpler for
  cookies (`Domain=.ourechoes.org` semantics already documented in
  ADR-0016), analytics, and SEO.
- **Tell every integration to follow redirects.** Rejected: not possible for
  Stripe webhooks (by design), and forcing the rest of the stack to opt
  into redirect-following just to paper over our own canonicalization is
  the wrong direction.
- **Put the canonical host in a constant rather than env-driven.** Rejected:
  preview deployments need `VERCEL_URL`, and local dev needs `localhost`.
  An env-resolved helper covers all three with no per-environment branching
  in callers.

## Links

- Architecture section updated: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- ADR index entry: [docs/adr/README.md](README.md)
- Memory log entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
- Helper: [`lib/env/site-origin.ts`](../../lib/env/site-origin.ts)
- Host routing: [`lib/tenancy/host-routing.ts`](../../lib/tenancy/host-routing.ts)
- Related: [ADR-0002 Canonical host routing foundation](0002-canonical-host-routing-foundation.md), [ADR-0016 Cross-subdomain auth cookie scope](0016-cross-subdomain-auth-cookie-scope.md)
