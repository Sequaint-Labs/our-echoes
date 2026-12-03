# ADR Index and Process

Architecture Decision Records (ADRs) capture durable technical decisions and why they were made.
Keep ADRs short, practical, and linked to the architecture source of truth.

## Quick Process

1. Read `../architecture/ARCHITECTURE.md`.
2. If a decision is architecture-impacting and non-trivial, create a new ADR from `template.md`.
3. Add the ADR to the index table below.
4. Update `../architecture/ARCHITECTURE.md` if the baseline architecture changed.
5. Append a dated note to `../memory/CHANGELOG.md`.
6. Use canonical role names when roles or permissions are part of the decision.

## Naming and Status

- File name format: `NNNN-short-kebab-case-title.md`
- Numbering: increment by 1 (0001, 0002, ...)
- Allowed status values: `Proposed`, `Accepted`, `Superseded`, `Deprecated`
- Canonical role terms: `Platform Owner`, `Platform Admin`, `Memorial Admin`, `Contributor`, `Visitor` (see ADR-0019 and ADR-0024; `Memorial Owner` is retired, and `Visitor` is behavior-based rather than stored)

## ADR Index


| ID   | Title                                       | Status   | Date       | Links                                                                                                                                  |
| ---- | ------------------------------------------- | -------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 0001 | Architecture governance and memory protocol | Accepted | 2026-04-25 | [ADR](0001-architecture-governance.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md)              |
| 0002 | Canonical host routing foundation           | Accepted | 2026-04-25 | [ADR](0002-canonical-host-routing-foundation.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md)    |
| 0003 | Tenant role model and RLS foundation        | Accepted | 2026-04-25 | [ADR](0003-tenant-role-model-and-rls-foundation.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0004 | Template create and site-scoped starter flow | Accepted | 2026-04-26 | [ADR](0004-template-create-and-site-scoped-starter.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0005 | Theme catalog scaffolding | Accepted | 2026-04-26 | [ADR](0005-theme-catalog-scaffolding.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0006 | PostHog integration foundation | Accepted | 2026-04-26 | [ADR](0006-posthog-foundation.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0007 | Theme runtime and origin-story governance MVP | Accepted | 2026-04-26 | [ADR](0007-theme-runtime-and-origin-story-governance-mvp.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0008 | Layout version migration and support scaffolding MVP | Accepted | 2026-04-26 | [ADR](0008-layout-version-migration-and-support-scaffolding.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0009 | Non-Stripe moderation and media reporting baseline | Accepted | 2026-04-26 | [ADR](0009-non-stripe-moderation-and-media-reporting-baseline.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0010 | Pre-auth create intake and auth redirect cookie | Accepted | 2026-04-26 | [ADR](0010-pre-auth-create-intake-and-auth-redirect-cookie.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0011 | Admin URL split and host routing | Accepted | 2026-04-26 | [ADR](0011-admin-url-split-and-host-routing.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0012 | Analytics with Google Consent Mode v2 (anonymous-before-consent) | Accepted | 2026-04-26 | [ADR](0012-analytics-and-consent-mode.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0013 | Site lifecycle - suspend, soft-delete, hard-purge, owner export | Accepted | 2026-04-26 | [ADR](0013-site-lifecycle-suspend-delete-export.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0014 | User deletion cascade policy and content preservation | Accepted | 2026-04-26 | [ADR](0014-user-deletion-cascade-and-content-preservation.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0015 | Memorial subdomain rename from Memorial Basics editor | Accepted | 2026-04-26 | [ADR](0015-memorial-subdomain-rename.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0016 | Cross-subdomain auth cookie scope | Accepted | 2026-04-26 | [ADR](0016-cross-subdomain-auth-cookie-scope.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0017 | Origin Story is a platform-global record | Accepted | 2026-04-26 | [ADR](0017-origin-story-is-platform-global.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0018 | Unified "Manage Admins" screen | Accepted | 2026-04-26 | [ADR](0018-unified-manage-admins-screen.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0019 | Collapse Memorial Owner into Memorial Admin and add per-site `is_unmoderated` flag | Accepted | 2026-04-27 | [ADR](0019-collapse-memorial-owner-into-admin-and-add-unmoderated-flag.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0020 | One-time EUR donation flow via Stripe Checkout | Accepted | 2026-04-26 | [ADR](0020-stripe-donation-flow.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0021 | Memorial publish / unpublish (draft mode) | Accepted | 2026-04-27 | [ADR](0021-memorial-publish-unpublish.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0022 | Canonical platform host is `www.ourechoes.org` | Accepted | 2026-04-26 | [ADR](0022-canonical-host-is-www.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0023 | Site health activity log and setup reminder workflow | Accepted | 2026-04-28 | [ADR](0023-site-health-activity-and-reminder-workflow.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0024 | Visitor behavior-only model and profile name split | Accepted | 2026-04-28 | [ADR](0024-visitor-behavior-only-and-profile-name-split.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0025 | P0 RLS, family-only media privacy, and auth hardening | Accepted | 2026-11-24 | [ADR](0025-p0-rls-family-privacy-and-auth-hardening.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0026 | Custom domains and Peter Nelson memorial parity | Accepted | 2026-11-24 | [ADR](0026-custom-domains-and-peter-memorial-parity.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0027 | Memorial SEO privacy defaults, access modes, and Trust & Safety controls | Accepted | 2026-11-24 | [ADR](0027-memorial-seo-privacy-modes-and-trust-safety.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0028 | Editorial UI design system refresh, pre-auth onboarding, and Share & Service Kit | Accepted | 2026-11-24 | [ADR](0028-editorial-ui-refresh-onboarding-and-share-kit.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0029 | Staging-to-main release versioning & governance | Accepted | 2026-11-26 | [ADR](0029-staging-to-main-release-versioning.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |
| 0030 | Open-source licensing and repo governance | Accepted | 2026-11-27 | [ADR](0030-open-source-licensing-and-repo-governance.md), [Architecture](../architecture/ARCHITECTURE.md), [Memory](../memory/CHANGELOG.md) |


## Lightweight Rules

- Prefer one ADR per meaningful decision, not per commit.
- Keep each ADR focused on context, decision, and consequences.
- If an ADR is superseded, update its status and point to the replacement ADR.