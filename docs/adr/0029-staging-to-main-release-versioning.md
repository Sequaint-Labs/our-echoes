# ADR-0029: Staging-to-Main Release Versioning & Governance

- Status: Accepted
- Date: 2026-11-26
- Deciders: Platform Owner (Bryan Nelson), Antigravity (Gemini)
- Affected Roles: `Platform Owner`, `Platform Admin`
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

Canonical role vocabulary: `Platform Owner`, `Platform Admin`, `Memorial Admin`, `Contributor`, `Visitor`.

## Context

`main` is wired directly to Vercel Production (`www.ourechoes.org`), while feature/security/UI branches were opening pull requests directly against `main`. Without an intermediate staging integration branch, SemVer release tags, or automated CI checks, merging any PR could immediately change production without an explicit release bundle or easy version traceability inside Platform Admin.

## Decision

- **Two-stage branch promotion (`staging` -> `main`)**: Feature, bugfix, and migration PRs target `staging`. Only versioned Release PRs from `staging` merge into `main` to deploy to Vercel Production (`www.ourechoes.org`).
- **SemVer tags & automated GitHub Releases**: Every Release PR targeting `main` must carry an untagged `X.Y.Z` version in `package.json`, enforced by `.github/workflows/ci.yml`. Merging to `main` triggers `.github/workflows/release-on-main.yml` to create an annotated `vX.Y.Z` tag and publish a GitHub Release (`CHANGELOG` / auto-generated release notes). `pnpm release:prepare <patch|minor|major|X.Y.Z> [--open-pr]` (`scripts/ops/prepare-release.mjs`) standardizes preparing releases from `staging`.
- **Internal build-version badge**: `next.config.mjs` injects `NEXT_PUBLIC_APP_VERSION`, `NEXT_PUBLIC_GIT_COMMIT_SHA`, and `NEXT_PUBLIC_DEPLOY_ENV` via `lib/version/build-info.mjs`, surfaced strictly inside `PlatformAdminSidebar` (`/platform-admin/*`) for `Platform Owner` and `Platform Admin` verification. Public memorial pages and the public footer remain version-free.

## Consequences

- Production commits on `main` correspond cleanly to tagged SemVer GitHub Releases (`v0.1.0` baseline prior to this workflow, `v0.2.0` onward under `ADR-0029`).
- Database-migration PRs held in `staging` never push changes to `www.ourechoes.org` until Supabase backups and migrations are coordinated and promoted in an explicit Release PR.
- Trade-off: releasing requires merging into `staging` first and promoting a Release PR to `main`, plus granting GitHub Actions write permission (`contents: write`) so `release-on-main.yml` can push tags and create releases.

## Alternatives Considered

- **Direct PRs to `main` with manual tagging**: Rejected because feature merges deploy immediately to production without a shared integration staging preview or version check.
- **Tag-gated production builds only**: Rejected in favor of standard Vercel `main` -> Production + `staging` -> Preview branch mapping paired with Release PRs, which needs zero custom Vercel deploy hooks.

## Links

- Architecture section updated: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- ADR index entry: [docs/adr/README.md](README.md)
- Memory log entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
