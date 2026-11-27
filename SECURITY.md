# Security Policy

## Reporting a Vulnerability

Families trust OurEchoes with personal photographs, bereavement stories, and private family memories. If you discover a security, privacy, or access-control vulnerability, **please do not report it in a public GitHub issue, discussion, or pull request.**

Instead, please report it privately using one of these channels:

1. **GitHub Private Vulnerability Reporting** on [`Sequaint-Labs/our-echoes`](https://github.com/Sequaint-Labs/our-echoes/security/advisories/new) (preferred when enabled).
2. **Email**: Send details to [hello@sequaint.com](mailto:hello@sequaint.com) with the subject `[Security] OurEchoes vulnerability report`.

Please include:

- A clear description of the vulnerability and potential impact.
- Step-by-step reproduction instructions or a minimal proof of concept.
- The affected route, SQL migration/policy, or module path if known.

We aim to acknowledge reports within 48 hours and work with you on a coordinated fix and disclosure timeline.

## Areas of Particular Sensitivity

- **Supabase Row-Level Security (RLS)** and tenant isolation between memorial sites.
- **`family_only` visibility enforcement** and short-lived signed URLs for the private `memorial-family-media` storage bucket.
- **Authentication, invite tokens, and role checks** (`Platform Owner`, `Platform Admin`, `Memorial Admin`, `Contributor`, `Visitor`).
- **Exif/metadata stripping**, file upload validation, HTML escaping in transactional emails, and webhook signature verification (Stripe).

## Supported Versions

Security fixes are applied to the active release branch (`main` / `staging`) deployed at [www.ourechoes.org](https://www.ourechoes.org).
