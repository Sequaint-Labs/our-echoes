## Summary

<!-- Describe what this pull request changes and why. -->

## Target Branch & Governance

- [ ] This PR targets `staging` (not `main`, per [ADR-0029](docs/adr/0029-staging-to-main-release-versioning.md))
- [ ] Preserves canonical role vocabulary (`Platform Owner`, `Platform Admin`, `Memorial Admin`, `Contributor`, `Visitor`)
- [ ] Preserves Supabase RLS and `family_only` media privacy boundaries (no client-side secret exposure)
- [ ] Updated [`docs/architecture/ARCHITECTURE.md`](docs/architecture/ARCHITECTURE.md) / ADRs / [`docs/memory/CHANGELOG.md`](docs/memory/CHANGELOG.md) if architectural or permission boundaries changed
- [ ] Contributions are licensed under the GNU AGPL v3.0 (`AGPL-3.0-only`)

## Verification

- [ ] `pnpm test`
- [ ] `pnpm lint`
