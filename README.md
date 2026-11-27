# OurEchoes.org

A quiet, ad-free place to gather photographs, stories, and milestones for someone who died — hosted free for families on [www.ourechoes.org](https://www.ourechoes.org), sustained by voluntary donations, and stewarded in the open by [Sequaint Labs](https://www.sequaint.com).

## Why it's open source

When a family puts together a memorial page, they shouldn't have to worry about banner ads beside someone's name, expiring trials, or losing their photographs if a service changes direction. OurEchoes.org runs on voluntary donations rather than subscriptions, and the platform itself is published under the **GNU Affero General Public License v3.0 (`AGPL-3.0-only`)** so anyone can inspect how data is handled, report or fix issues, or self-host their own instance.

Every memorial also includes one-click **full-resolution ZIP archive export** (`original photos, videos, messages, and timeline entries`) so a family always holds a complete offline copy.

## What OurEchoes includes

- **Multi-tenant memorial pages (`*.ourechoes.org` + custom domains)** routed via Next.js `proxy.ts` with canonical host separation (`www.ourechoes.org` vs `<slug>.ourechoes.org`).
- **Draft-first onboarding & setup checklist** (`PreAuthCreateIntake`, progressive site setup, and **Preview as Visitor** mode).
- **Celebration of Life Service Kit**: printable vector SVG / high-res PNG QR codes for programs, full-screen reception slideshow, and pre-written WhatsApp/email share copy.
- **Calm gallery & timeline**: automatic iPhone `.heic` conversion, client-side EXIF/GPS coordinate stripping, up to 50 MB video uploads, and configurable color themes & botanical motifs.
- **Family-first privacy & moderation**:
  - Rotating HMAC-signed **Family Invite links** (`/join-family`) so relatives post right away while wider acquaintances wait in an approval queue.
  - Per-photo & per-message `family_only` visibility enforced with Supabase RLS and short-lived signed URLs from a private storage bucket (`memorial-family-media`).
  - Anti-spam rate limiting and optional Cloudflare Turnstile verification.
- **Privacy-respecting analytics & voluntary support**: EU-first Consent Mode v2 (GA4/GTM & PostHog cookieless/memory-only until consented) and one-time EUR donations via Stripe Checkout.

## Tech Stack

- **Framework**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4
- **Database, Auth & Storage**: Supabase (PostgreSQL with deny-by-default RLS, Auth, Storage)
- **Payments & Email**: Stripe Checkout + webhooks, Resend (optional transactional notifications)
- **Testing**: Built-in Node.js test runner (`node --experimental-strip-types --test`)

## Local Development

### Prerequisites

- Node.js 22+
- [pnpm](https://pnpm.io/) (`corepack enable`)
- A [Supabase](https://supabase.com) project (or local Supabase CLI instance)

### Setup

1. Clone the repository and install dependencies:

   ```bash
   git clone https://github.com/Sequaint-Labs/our-echoes.git
   cd our-echoes
   pnpm install
   ```

2. Copy `.env.example` to `.env.local` and fill in your Supabase URL, keys, and any optional integrations (Stripe, Resend, Turnstile, PostHog):

   ```bash
   cp .env.example .env.local
   ```

3. Apply the SQL migrations in `supabase/migrations/` in chronological order against your Supabase database (for example with the Supabase CLI: `supabase db push`).

4. Start the development server:

   ```bash
   pnpm dev
   ```

5. Open the app:
   - Canonical platform surface: [http://localhost:3000](http://localhost:3000)
   - Tenant memorial preview (replace `<slug>` with an existing memorial slug): `http://<slug>.localhost:3000` (see [`docs/ops/local-development.md`](docs/ops/local-development.md))

### Useful Commands

```bash
pnpm test       # Run the node:test suite
pnpm lint       # Run ESLint
pnpm build      # Create a production build
```

## Architecture & Governance

- Architecture overview: [`docs/architecture/ARCHITECTURE.md`](docs/architecture/ARCHITECTURE.md)
- Architecture Decision Records: [`docs/adr/README.md`](docs/adr/README.md)
- Canonical role terminology & agent workflow: [`AGENTS.md`](AGENTS.md)

## Contributing, Security & License

- Contributions are welcome — please read [`CONTRIBUTING.md`](CONTRIBUTING.md) and our [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) first.
- Please **do not** report security or privacy vulnerabilities in public GitHub issues; see [`SECURITY.md`](SECURITY.md).
- Licensed under the **GNU Affero General Public License v3.0 (`AGPL-3.0-only`)** — see [`LICENSE`](LICENSE). Copyright © 2026 Sequaint Labs B.V.
