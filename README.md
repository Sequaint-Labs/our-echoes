<a id="readme-top"></a>

<div align="center">

[![CI][ci-shield]][ci-url]
[![Release][release-shield]][release-url]
[![Contributors][contributors-shield]][contributors-url]
[![Stargazers][stars-shield]][stars-url]
[![Issues][issues-shield]][issues-url]
[![GNU AGPL v3.0 License][license-shield]][license-url]

<br />

<a href="https://www.ourechoes.org">
  <img src="docs/assets/logo.svg" alt="OurEchoes.org Logo" width="80" height="80">
</a>

<h3 align="center">OurEchoes.org</h3>

<p align="center">
  Quiet, ad-free memorial websites for families to gather photographs, stories, and milestones — hosted free through voluntary donations.
  <br />
  <a href="docs/architecture/ARCHITECTURE.md"><strong>Explore the docs »</strong></a>
  <br />
  <br />
  <a href="https://www.ourechoes.org">View Live Site</a>
  &middot;
  <a href="https://peter.tudhopenelson.com">Real Example</a>
  &middot;
  <a href="https://github.com/Sequaint-Labs/our-echoes/issues/new?template=bug_report.yml">Report Bug</a>
  &middot;
  <a href="https://github.com/Sequaint-Labs/our-echoes/issues/new?template=feature_request.yml">Request Feature</a>
  &middot;
  <a href="https://github.com/Sequaint-Labs/our-echoes/security/advisories/new">Security Advisory</a>
</p>
</div>

<details>
  <summary>Table of Contents</summary>
  <ol>
    <li>
      <a href="#about-the-project">About The Project</a>
      <ul>
        <li><a href="#built-with">Built With</a></li>
      </ul>
    </li>
    <li>
      <a href="#getting-started">Getting Started</a>
      <ul>
        <li><a href="#prerequisites">Prerequisites</a></li>
        <li><a href="#installation">Installation</a></li>
      </ul>
    </li>
    <li><a href="#usage">Usage</a></li>
    <li><a href="#architecture--security">Architecture &amp; Security</a></li>
    <li><a href="#roadmap">Roadmap</a></li>
    <li><a href="#contributing">Contributing</a></li>
    <li><a href="#license">License</a></li>
    <li><a href="#contact">Contact</a></li>
    <li><a href="#acknowledgments">Acknowledgments</a></li>
  </ol>
</details>

## About The Project

[![OurEchoes.org Screen Shot][product-screenshot]](https://www.ourechoes.org)

OurEchoes.org began after creating a memorial site for Bryan Nelson's father, Peter. When a family puts together a memorial page, they should not have to worry about banner ads beside someone's name, expiring free trials, flower upsells, or losing their photographs if a service changes direction.

The hosted platform at [www.ourechoes.org](https://www.ourechoes.org) runs on voluntary donations rather than subscriptions, and the codebase is published under the **GNU Affero General Public License v3.0 (`AGPL-3.0-only`)** so anyone can inspect how data is handled, contribute improvements, or self-host an instance. Every memorial also includes a one-click **full-resolution ZIP archive export** (`original photos, videos, messages, and timeline entries`) so families always hold an offline copy.

Key capabilities included out of the box:

- **Multi-tenant memorial sites (`*.ourechoes.org`)**: Host-based routing in `proxy.ts` separates the canonical storefront (`www.ourechoes.org`) from individual memorial sub-sites (`<slug>.ourechoes.org`).
- **Draft-first onboarding & Visitor preview**: Unauthenticated intake (`PreAuthCreateIntake`), progressive setup checklist, and a **Preview as Visitor** toggle before publishing.
- **Celebration of Life Service Kit**: Downloadable vector SVG / crisp PNG QR codes for printed programs, full-screen reception slideshow, and share copy for WhatsApp or email.
- **Calm gallery & timeline**: Automatic iPhone `.heic` conversion, client-side EXIF/GPS stripping on upload, up to 50 MB video uploads, per-site color themes, and botanical motifs.
- **Family-first privacy & moderation**: Rotating HMAC-signed **Family Invite links** (`/join-family`), `family_only` visibility enforced with Supabase RLS and private signed URLs (`memorial-family-media`), anti-spam rate limiting, and optional Cloudflare Turnstile verification.
- **Respectful analytics & voluntary support**: EU-first Consent Mode v2 (GA4/GTM and PostHog cookieless/memory-only until consented) and one-time EUR donations via Stripe Checkout.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

### Built With

* [![Next.js][nextjs-shield]][nextjs-url]
* [![React][react-shield]][react-url]
* [![TypeScript][typescript-shield]][typescript-url]
* [![Tailwind CSS][tailwind-shield]][tailwind-url]
* [![Supabase][supabase-shield]][supabase-url]
* [![PostgreSQL][postgres-shield]][postgres-url]
* [![Stripe][stripe-shield]][stripe-url]
* [![Resend][resend-shield]][resend-url]

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Getting Started

Run a local multi-tenant OurEchoes.org development environment backed by your own Supabase project.

### Prerequisites

- **Node.js 22+**
- **pnpm** (`corepack enable`)
- A **[Supabase](https://supabase.com)** project (hosted or local Supabase CLI)

### Installation

1. Clone the repository and install dependencies:

   ```sh
   git clone https://github.com/Sequaint-Labs/our-echoes.git
   cd our-echoes
   pnpm install
   ```

2. Create your local environment file from `.env.example` and configure your Supabase URL, keys, and any optional integrations (Stripe, Resend, Turnstile, PostHog):

   ```sh
   cp .env.example .env.local
   ```

3. Apply the SQL migrations in `supabase/migrations/` in chronological order against your Supabase database:

   ```sh
   supabase db push
   ```

4. Start the local development server:

   ```sh
   pnpm dev
   ```

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Usage

Once `pnpm dev` is running, OurEchoes.org routes traffic using the request hostname (wildcard `*.localhost` resolves to `127.0.0.1` on macOS and Linux without editing `/etc/hosts`):

| Local URL | Surface | Purpose |
| --- | --- | --- |
| `http://localhost:3000` | Canonical storefront | Editorial landing page, `/for-services`, `/our-story`, `/support` |
| `http://localhost:3000/create` | Onboarding intake | Draft-first memorial creation flow |
| `http://localhost:3000/platform-admin` | Platform administration | Global site health, donations funnel, theme catalog governance |
| `http://<slug>.localhost:3000` | Tenant memorial site | Public memorial gallery, stories, and timeline |
| `http://<slug>.localhost:3000/admin` | Memorial Admin shell | Moderation queue, family invites, QR Service Kit, ZIP export |

See [`docs/ops/local-development.md`](docs/ops/local-development.md) for host-routing and authentication details.

Common workspace commands:

```sh
pnpm test       # Run the built-in node:test suite
pnpm lint       # Run ESLint across the codebase
pnpm build      # Build the Next.js production bundle
```

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Architecture & Security

OurEchoes.org enforces tenant boundaries at both the routing layer and database RLS layer using five canonical product roles documented in [`AGENTS.md`](AGENTS.md):

- **Platform Owner** — Owns platform policy and long-term direction.
- **Platform Admin** — Global administrative access across all memorial sites.
- **Memorial Admin** — Manages a single memorial site.
- **Contributor** — Creates or edits memorial content under site permissions (auto-approved when `is_family` or `is_unmoderated` is set, unless `suspended_at` blocks writes).
- **Visitor** — Unauthenticated public viewer (not a stored role).

Further documentation:

- Architecture source of truth: [`docs/architecture/ARCHITECTURE.md`](docs/architecture/ARCHITECTURE.md)
- Architecture Decision Records: [`docs/adr/README.md`](docs/adr/README.md)
- Agent & governance guide: [`AGENTS.md`](AGENTS.md)
- Operational memory log: [`docs/memory/CHANGELOG.md`](docs/memory/CHANGELOG.md)

> [!IMPORTANT]
> Please **do not** report security or privacy vulnerabilities in public GitHub issues. Use [GitHub Private Vulnerability Reporting](https://github.com/Sequaint-Labs/our-echoes/security/advisories/new) or follow the disclosure instructions in [`SECURITY.md`](SECURITY.md).

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Roadmap

- [x] Multi-tenant `*.ourechoes.org` routing, deny-by-default PostgreSQL RLS, and `family_only` private storage bucket
- [x] Editorial storefront, Celebration of Life Service Kit (QR codes & slideshow), and full-resolution ZIP archive export
- [x] Voluntary EUR Stripe donation flow and public `AGPL-3.0-only` open-source release
- [x] Memorial privacy modes (`public`, `unlisted`, `passcode`, `members_only`), Moderation Shield, and Dispute Hold controls
- [x] Self-serve custom domain support for individual memorial sites
- [ ] Optional activity digest notifications for Memorial Admins

See the [open issues](https://github.com/Sequaint-Labs/our-echoes/issues) for proposed features, bug reports, and active discussions.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Contributing

Contributions make open-source tools safer, calmer, and longer-lasting for the families who depend on them. Please read [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) before opening a pull request.

Per our release policy ([`ADR-0029`](docs/adr/0029-staging-to-main-release-versioning.md)), **feature, bugfix, security, and migration pull requests target `staging`** (not `main`, which is reserved for versioned releases):

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/your-improvement`)
3. Commit your changes (`git commit -m "feat: add concise description"`)
4. Push to your fork (`git push origin feature/your-improvement`)
5. Open a Pull Request targeting **`staging`**

<a href="https://github.com/Sequaint-Labs/our-echoes/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=Sequaint-Labs/our-echoes" alt="Contributors" />
</a>

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## License

Distributed under the **GNU Affero General Public License v3.0 (`AGPL-3.0-only`)**. See [`LICENSE`](LICENSE) for the full license text.

Copyright © 2026 Sequaint Labs B.V.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Contact

Stewarded by **Bryan Nelson** at [Sequaint Labs](https://www.sequaint.com) — `hello@sequaint.com`

Live Platform: [https://www.ourechoes.org](https://www.ourechoes.org) · Project Link: [https://github.com/Sequaint-Labs/our-echoes](https://github.com/Sequaint-Labs/our-echoes)

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Acknowledgments

* [Peter Tudhope Nelson's Memorial](https://peter.tudhopenelson.com) — the real family memorial that inspired OurEchoes.org
* [Our Story](https://www.ourechoes.org/our-story) — why calm, donation-supported memorial hosting belongs in the open
* [Support OurEchoes.org](https://www.ourechoes.org/support) — voluntary contributions that keep memorials free and ad-free
* [Best-README-Template](https://github.com/othneildrew/Best-README-Template) — README structure and badge conventions
* [Shields.io](https://shields.io) — repository and technology badges

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- MARKDOWN LINKS & IMAGES -->
[ci-shield]: https://img.shields.io/github/actions/workflow/status/Sequaint-Labs/our-echoes/ci.yml?branch=main&style=for-the-badge
[ci-url]: https://github.com/Sequaint-Labs/our-echoes/actions/workflows/ci.yml
[release-shield]: https://img.shields.io/github/v/release/Sequaint-Labs/our-echoes?style=for-the-badge
[release-url]: https://github.com/Sequaint-Labs/our-echoes/releases
[contributors-shield]: https://img.shields.io/github/contributors/Sequaint-Labs/our-echoes.svg?style=for-the-badge
[contributors-url]: https://github.com/Sequaint-Labs/our-echoes/graphs/contributors
[stars-shield]: https://img.shields.io/github/stars/Sequaint-Labs/our-echoes.svg?style=for-the-badge
[stars-url]: https://github.com/Sequaint-Labs/our-echoes/stargazers
[issues-shield]: https://img.shields.io/github/issues/Sequaint-Labs/our-echoes.svg?style=for-the-badge
[issues-url]: https://github.com/Sequaint-Labs/our-echoes/issues
[license-shield]: https://img.shields.io/github/license/Sequaint-Labs/our-echoes.svg?style=for-the-badge
[license-url]: https://github.com/Sequaint-Labs/our-echoes/blob/main/LICENSE
[product-screenshot]: docs/assets/ourechoes-hero.png
[nextjs-shield]: https://img.shields.io/badge/Next.js_16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white
[nextjs-url]: https://nextjs.org/
[react-shield]: https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB
[react-url]: https://react.dev/
[typescript-shield]: https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white
[typescript-url]: https://www.typescriptlang.org/
[tailwind-shield]: https://img.shields.io/badge/Tailwind_CSS_v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white
[tailwind-url]: https://tailwindcss.com/
[supabase-shield]: https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white
[supabase-url]: https://supabase.com/
[postgres-shield]: https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white
[postgres-url]: https://www.postgresql.org/
[stripe-shield]: https://img.shields.io/badge/Stripe-635BFF?style=for-the-badge&logo=stripe&logoColor=white
[stripe-url]: https://stripe.com/
[resend-shield]: https://img.shields.io/badge/Resend-000000?style=for-the-badge&logo=resend&logoColor=white
[resend-url]: https://resend.com/
