# Platform Infrastructure Foundation Notes

## Domain Intent

- Canonical production domain: `ourechoes.org`
- Primary redirect domain: `ourechoes.com` -> `ourechoes.org`
- Wildcard tenant routing: `*.ourechoes.org`

## Vercel Domain/DNS Checklist (Manual Dashboard Action Required)

These steps must be completed in the Vercel dashboard after CLI authentication is fixed:

1. Add domains to the Vercel project:
  - `ourechoes.org`
  - `www.ourechoes.org`
  - `ourechoes.com`
  - `www.ourechoes.com`
  - `*.ourechoes.org`
2. Set `www.ourechoes.org` as the production canonical platform host (see ADR-0022).
3. Configure redirects:
  - `ourechoes.org` (apex) -> `www.ourechoes.org` (307/308)
  - `ourechoes.com` -> `www.ourechoes.org` (308)
  - `www.ourechoes.com` -> `www.ourechoes.org` (308)
4. Apply DNS records at the registrar/DNS host:
  - Apex (`ourechoes.org`): ALIAS/ANAME (or A) to Vercel target.
  - `www`: CNAME to `cname.vercel-dns.com`.
  - `*`: CNAME to `cname.vercel-dns.com` for wildcard tenant subdomains.
5. Verify HTTPS certificates are issued for apex and wildcard domains.

## Supabase Context Guardrail

- Confirm you are targeting your intended Supabase organization (`<your-supabase-org-slug>`) before linking or running pushes.
- Local CLI project ref should match `<your-supabase-project-ref>`.

## Supabase Auth Checklist (Create Memorial Flow)

The create memorial onboarding now captures memorial details before auth and then continues via email auth callback. For this to work consistently:

1. In Supabase Auth URL settings, add callback URLs for every host used:
  - `http://127.0.0.1:3000/auth/callback`
  - `http://localhost:3000/auth/callback`
  - `https://ourechoes.org/auth/callback`
  - `https://www.ourechoes.org/auth/callback`
2. Keep the Site URL aligned with your active environment host for local testing (usually `http://127.0.0.1:3000` or `http://localhost:3000`).
3. Configure an SMTP provider in Supabase Auth if you need deterministic delivery during local QA (default Supabase mail is rate-limited and can delay delivery).
4. `RESEND_API_KEY` is not used by Supabase sign-in/magic-link flow in this app codepath; it is only for direct app email sends (notifications/invites).

## PostHog Foundation

- Project target: create a dedicated `OurEchoes` PostHog project in the EU region when available.
- Vercel public env vars for this app:
  - `NEXT_PUBLIC_POSTHOG_KEY` -> project API key (`phc_...`) from PostHog project settings.
  - `NEXT_PUBLIC_POSTHOG_HOST` -> `https://eu.i.posthog.com` (EU host).
- Keep secrets out of git: only public key/host placeholders belong in `.env.example`.
- App integration now initializes PostHog only from `NEXT_PUBLIC_POSTHOG_KEY` and `NEXT_PUBLIC_POSTHOG_HOST` (no hardcoded keys/hosts).

### PostHog Verification Quick Check

1. Ensure both vars are set in Vercel for the target environment (Preview/Production).
2. Open any app route and navigate to another route.
3. In PostHog Live Events, confirm `$pageview` events appear with route properties.
4. If testing tenant context (`?site=<slug>` or `<slug>.ourechoes.org`), confirm `site_slug` appears in event properties.