# ADR-0016: Cross-Subdomain Auth Cookie Scope

- Status: Accepted
- Date: 2026-04-26
- Deciders: Platform engineering
- Affected Roles: Platform Owner, Platform Admin, Memorial Owner, Memorial Admin, Contributor
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
- Related Decisions: [ADR-0011](0011-admin-url-split-and-host-routing.md), [ADR-0015](0015-memorial-subdomain-rename.md)

## Context

Supabase auth cookies (`sb-*`) issued by `@supabase/ssr` were host-only by
default — no `Domain` attribute. That meant a session minted on `ourechoes.org`
was not sent to `<tenant>.ourechoes.org` (or `localhost` ↔ `<tenant>.localhost`
in dev). The Memorial Basics editor (ADR-0015) now redirects the browser to a
new subdomain when a Memorial Owner renames a site, and the user landed on
`/auth/login` because the session cookie did not follow the host change. Any
authenticated server action on a tenant subdomain after a cross-host
navigation hit the same problem.

## Decision

- Scope Supabase auth cookies (only names matching `sb-*`) to the platform
  apex via a `Domain` attribute decided at request time:
  - `*.localhost` (and bare `localhost`) → no `Domain` (host-only). See
    follow-up note below — Chromium silently drops `Domain=localhost` writes,
    so the cross-subdomain primitive is not available in dev.
  - `*.ourechoes.org` (and `ourechoes.org` / `www.ourechoes.org`) → `Domain=.ourechoes.org`
  - Any other host (Vercel preview, raw IPs, legacy domains in transit) → no `Domain` (host-only fallback)
- Implement the decision in a single pure helper `getAuthCookieDomain(host)`
  in `lib/auth/cookie-domain.ts` (with a `.mjs` mirror for `node:test`).
- Apply the helper in `lib/supabase/server.ts` (`createServerClient` cookie
  adapter), `lib/supabase/client.ts` (`createBrowserClient` cookie adapter),
  and `lib/supabase/middleware.ts` (the proxy/middleware refresh path — so
  refresh-driven `setAll` writes don't shadow the apex-scoped cookies with
  host-only ones). Do not modify `lib/supabase/admin.ts` (service role).
- Limit the change to cookies whose name starts with `sb-`. All other cookies
  (PostHog, GTM, `oe_consent`, app cookies) keep their existing scope.
- On every domain-scoped write, also emit a host-only `Max-Age=0` for the same
  cookie name. This evicts any pre-existing host-only `sb-*` cookie that was
  set before this change rolled out and would otherwise silently shadow the
  new domain-scoped cookie on its original host.
- Sign-out: the same wrapper supplies `Domain` on remove writes so the browser
  actually clears the cookie that was set with `Domain` previously, and also
  emits a host-only `Max-Age=0` so legacy host-only cookies are cleaned up.

## Consequences

- Pros:
  - Subdomain-rename redirect (ADR-0015) preserves the session.
  - Authenticated server actions on tenant subdomains work without forcing a
    re-login when the user navigated from the canonical host.
  - One helper + decision table; cookie-domain logic lives in one place.
- Trade-offs:
  - Auth cookies are now visible to every subdomain of the apex (this is by
    design and necessary for SSO across memorial sites). Other cookies are
    deliberately untouched to keep the blast radius small.
  - During a short post-deploy migration window, returning users will have
    both an old host-only and a new domain-scoped cookie; the wrapper evicts
    the host-only one on the next write/clear.
  - Vercel preview deployments stay host-only (each preview is a single host;
    sharing across previews is not required and would risk leaking sessions
    between branches).

## Alternatives Considered

- Per-subdomain re-authentication on every host change: rejected — punishes
  users for an internal redirect they did not initiate (e.g. subdomain
  rename), and breaks the implicit expectation that "still on ourechoes.org"
  means "still signed in".
- Server-side session bridging via a one-shot token at the redirect target:
  rejected as over-engineered for our trust boundary; the apex already owns
  every subdomain we care about, and `Domain=.ourechoes.org` is the standard
  primitive for this case.
- Setting `Domain` globally via `cookieOptions`: rejected because
  `cookieOptions` applies to all writes through the SSR client; per-cookie
  filtering on the `sb-` prefix is safer and easier to reason about.

## Follow-up Note (2026-04-26): Localhost is host-only

Initial rollout returned `Domain=.localhost` for `*.localhost` hosts on the
theory that browsers would treat it the same as `Domain=.ourechoes.org`. In
practice Chromium silently drops any `Set-Cookie` whose `Domain` attribute
resolves to `localhost` because the single-label TLD has no registered
domain. The `sb-*` cookies were therefore never persisted from
`*.localhost:3000` after sign-in, and password sign-in appeared to fail
(server-side `getUser()` saw no session and `updateSession` redirected back
to `/auth/login`). Firefox additionally partitions localhost cookies by
port, which makes `Domain=` sharing impossible across `localhost:3000` and
its `*.localhost:3000` siblings even on browsers that accept the write.

We now return `undefined` for any localhost-suffixed host, leaving the
cookie host-only in dev. Cross-subdomain SSO still works as designed in
production on the multi-label `.ourechoes.org` apex; in dev each
`<slug>.localhost:3000` requires its own sign-in, which is acceptable for a
local development environment. The scoping decision is unchanged for
production.

## Links

- Helper: [lib/auth/cookie-domain.ts](../../lib/auth/cookie-domain.ts)
- Server adapter: [lib/supabase/server.ts](../../lib/supabase/server.ts)
- Browser adapter: [lib/supabase/client.ts](../../lib/supabase/client.ts)
- Tests: [tests/auth-cookie-domain.test.mjs](../../tests/auth-cookie-domain.test.mjs)
- ADR index entry: [docs/adr/README.md](README.md)
- Memory log entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
