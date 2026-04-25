# ADR-0010: Pre-auth Create Intake and Auth Redirect Cookie

- Status: Accepted
- Date: 2026-04-26
- Deciders: Platform Owner and Platform Admin delegates
- Recorded By: Codex 5.3 (agent)
- Affected Roles: Platform Owner, Platform Admin, Memorial Owner, Memorial Admin, Contributor, Visitor
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

## Context

Create memorial onboarding needed to collect memorial-person basics before authentication, then continue seamlessly after sign-in.
The existing flow redirected unauthenticated users from `/create` directly to login and, for new users, attempted to continue before a valid session was established.
Additionally, email auth redirects for non-root paths depended on callback query values that can fail Supabase redirect URL matching when not explicitly allow-listed.

## Decision

- Keep `/create` accessible pre-auth and add a first-step intake with a sincere note from Bryan plus "who is this memorial for?" capture.
- Preserve intake draft values in the redirect path and carry them through login to post-auth create setup.
- Switch new-user signup flow to magic-link based continuation instead of immediate local redirect after `signUp`.
- Store post-auth path in a short-lived cookie and use a stable callback URL (`/auth/callback`) for email auth links.
- Resolve final redirect in `/auth/callback` from query or cookie, then clear the cookie.

## Consequences

- Pros: memorial creator onboarding now captures required context before auth and keeps it through authentication.
- Pros: email auth callback URL remains stable, reducing redirect allow-list fragility for create-flow paths.
- Pros: new-user flow no longer depends on session assumptions immediately after sign-up.
- Trade-off: callback route now relies on a short-lived redirect cookie in addition to query params.

## Alternatives Considered

- Keep `/create` auth-gated and collect all memorial data post-auth only.
  - Rejected: did not meet product requirement for pre-auth memorial-person intake.
- Continue using callback query (`?next=...`) as the primary redirect transport only.
  - Rejected: brittle with literal redirect URL allow-list matching in Supabase environments.
- Persist draft only in browser storage.
  - Rejected: not reliable for callback-based email flows across tabs/windows and is harder to debug server-side.

## Links

- Architecture baseline: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- ADR index: [docs/adr/README.md](README.md)
- Memory log: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
- Create page flow: [app/create/page.tsx](../../app/create/page.tsx)
- Pre-auth intake: [app/create/pre-auth-intake.tsx](../../app/create/pre-auth-intake.tsx)
- Login flow: [app/auth/login/page.tsx](../../app/auth/login/page.tsx)
- Callback flow: [app/auth/callback/route.ts](../../app/auth/callback/route.ts)
