# ADR-0030: Open-Source Licensing and Repository Governance

- Status: Accepted
- Date: 2026-11-27
- Deciders: Platform Owner (Bryan Nelson)
- Affected Roles: `Platform Owner`, `Platform Admin`, `Memorial Admin`, `Contributor`, `Visitor`
- Related Architecture: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- Related Memory Entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)

Canonical role vocabulary: `Platform Owner`, `Platform Admin`, `Memorial Admin`, `Contributor`, `Visitor`.

## Context

OurEchoes.org is hosted free for families on `www.ourechoes.org` and sustained through voluntary donations (no banner ads, no upsells, no annual renewal bills). Sequaint Labs B.V. publicly describes OurEchoes as open source, and opening the codebase lets families and contributors verify privacy guarantees (RLS, `family_only` signed URLs, EXIF/GPS stripping, ZIP archive exports) or self-host their own instance.

Before publishing `Sequaint-Labs/our-echoes`, the repository needed an explicit license, community/security documentation, an on-site explanation of why the software is open source, and cleanup of template boilerplate and personal/operational identifiers.

## Decision

- **Adopt `GNU AGPL v3.0` (`AGPL-3.0-only`)** in [`LICENSE`](../../LICENSE) and `package.json`, Copyright © 2026 Sequaint Labs B.V., ensuring anyone who modifies and hosts the platform over a network must also share their changes openly.
- **Document the open-source commitment on the site** across `Why OurEchoes exists` (`ORIGIN_STORY_DEFAULTS` + `OriginStoryModule`), `/our-story`, `/support`, `Plain terms`, `DignitySupportPrompt`, and the global footer, linking transparently to `https://github.com/Sequaint-Labs/our-echoes`.
- **Publish standard OSS governance & hygiene files**: replace legacy v0 boilerplate `README.md` with an OurEchoes guide, add `CONTRIBUTING.md`, `SECURITY.md` (private vulnerability disclosure for RLS/privacy/auth reports), and `CODE_OF_CONDUCT.md`, neutralize `.env.example` analytics IDs while documenting Turnstile/Resend variables, remove unrelated `docs/consulting-terms-and-conditions.md`, duplicate `package-lock.json`, and the broken orphan `reference/peter-nelson-memorial` gitlink, and scrub personal emails/internal operational IDs from non-migration docs and reference SQL scripts.
- **Publish publicly with templates & vulnerability reporting**: land all cleanup, `.github/ISSUE_TEMPLATE/*` forms, `.github/pull_request_template.md`, and site updates on `staging` and `main`, remove unused legacy assets (`public/peter-nelson-hero.png`, `scripts/test-placeholder.mjs`), close stale bootstrap PRs `#1`/`#2`, enable GitHub Private Vulnerability Reporting and repository topics, and flip `Sequaint-Labs/our-echoes` visibility to `PUBLIC`.

## Consequences

- Pros: aligns OurEchoes.org's codebase and public promises on `www.ourechoes.org` and `sequaint.com`, protects the platform against closed-source commercial appropriation under AGPL-3.0, and gives clear self-hosting and security-reporting paths.
- Trade-off: external contributors must license PRs under AGPL-3.0 and target `staging` per ADR-0029; pre-OSS git history still contains historical commits (such as early bootstrap SQL/handoff docs) noted for owner review prior to public visibility flip.

## Alternatives Considered

- **MIT / Apache-2.0**: rejected because permissive licenses allow commercial ad-supported memorial platforms to wrap and fork the codebase privately without contributing back.
- **Closing the source on `sequaint.com`**: rejected because free donation-funded memorial stewardship is strengthened by full transparency and family exit freedom.

## Links

- Architecture section updated: [docs/architecture/ARCHITECTURE.md](../architecture/ARCHITECTURE.md)
- ADR index entry: [docs/adr/README.md](README.md)
- Memory log entry: [docs/memory/CHANGELOG.md](../memory/CHANGELOG.md)
