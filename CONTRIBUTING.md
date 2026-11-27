# Contributing to OurEchoes

Thank you for helping improve OurEchoes. This software powers quiet, ad-free memorial pages for families at [www.ourechoes.org](https://www.ourechoes.org) and is developed in the open under the GNU Affero General Public License v3.0 (`AGPL-3.0-only`).

## Before You Start

- Please read and follow our [Code of Conduct](CODE_OF_CONDUCT.md).
- Review the architectural baseline in [`docs/architecture/ARCHITECTURE.md`](docs/architecture/ARCHITECTURE.md) and [`AGENTS.md`](AGENTS.md) so terminology and permission boundaries stay consistent.
- Please keep our **canonical role vocabulary** intact across code, docs, and tests:
  `Platform Owner`, `Platform Admin`, `Memorial Admin`, `Contributor`, `Visitor` (no `Memorial Owner` role).

## Local Setup

1. Install Node.js 22+ and `pnpm`.
2. Install packages with `pnpm install`.
3. Copy `.env.example` to `.env.local` and configure your Supabase instance.
4. Apply the SQL migrations in `supabase/migrations/`.
5. Run `pnpm dev` (`http://localhost:3000` for platform routes; `http://<slug>.localhost:3000` for tenant routes). See [`docs/ops/local-development.md`](docs/ops/local-development.md).

## Branching & Pull Requests

- Target **`staging`** for all feature, bugfix, documentation, and database migration pull requests.
- Do **not** target `main` directly; `main` receives versioned Release PRs promoted from `staging` (see [ADR-0029](docs/adr/0029-staging-to-main-release-versioning.md)).
- Keep database schema and RLS changes additive inside timestamped files in `supabase/migrations/`. Never weaken `family_only` RLS policies or expose `public.profiles.email`.

## Checks Before Submitting

Please verify these locally before opening a pull request:

```bash
pnpm test
pnpm lint
```

If your change alters system boundaries, permission models, database schemas, or engineering policy:

1. Update [`docs/architecture/ARCHITECTURE.md`](docs/architecture/ARCHITECTURE.md).
2. Add an ADR from [`docs/adr/template.md`](docs/adr/template.md) and register it in [`docs/adr/README.md`](docs/adr/README.md) when a durable trade-off is involved.
3. Append a concise entry to [`docs/memory/CHANGELOG.md`](docs/memory/CHANGELOG.md).

## Licensing of Contributions

By submitting a pull request to this repository, you agree that your contributions will be licensed under the **GNU Affero General Public License v3.0 (`AGPL-3.0-only`)**, matching [`LICENSE`](LICENSE).

## Security Issues

If you discover a security, privacy, or access-control vulnerability, please **do not** open a public issue or pull request. Follow [`SECURITY.md`](SECURITY.md) instead.
