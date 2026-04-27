# Linear Bootstrap for OurEchoes.org

This document bootstraps Linear tracking from the current in-repo execution state.

Source references:
- `docs/plans/our-echoes-multisite-plan.md`
- `docs/memory/CHANGELOG.md`
- `docs/architecture/ARCHITECTURE.md`

## What this seed creates

- Team: `OurEchoes.org` (key: `OE`)
- Projects:
  - `Core Multisite Foundation`
  - `Memorial Experience and Donations`
  - `Governance, Moderation, and Compliance`
  - `Platform Infra and Observability`
- Issues:
  - Phase issues mapped to current status (`completed`, `in_progress`, `pending`)
  - Infra issues for Vercel, Supabase, and PostHog
  - Governance cadence issue for architecture/ADR/memory updates

## One-time auth setup

1. Create a Linear personal API key in Linear settings.
2. Put it in a local env file at repo root (recommended `.env.local`):

```bash
echo 'LINEAR_API_KEY="lin_api_xxx"' >> .env.local
```

Optional fallback key name:

```bash
echo 'LINEAR_TOKEN="lin_api_xxx"' >> .env.local
```

The script auto-loads env files in this order:
- `.env` first
- `.env.local` second (overrides values from `.env`)
- already exported shell variables always win over file values

## Run the seed

Preview first:

```bash
node scripts/ops/seed-linear.mjs --dry-run
```

Apply:

```bash
node scripts/ops/seed-linear.mjs
```

Optional overrides:

```bash
node scripts/ops/seed-linear.mjs --team-name="OurEchoes.org" --team-key="OE"
```

## Notes

- The script reuses existing team, project, and issue records by key/name/title.
- If an issue already exists, the script updates its workflow state to match seeded status when needed.
- API failures now include operation context and GraphQL error details (or raw response body when available).
- If team creation with `--team-key` fails due workspace constraints, the script retries team creation without explicit key.
- No manual `source .env.local` step is needed.
- No secrets are written to repository files.
