# ADR-0028: Editorial UI Design System Refresh, Pre-Auth Onboarding, and Share & Service Kit

- **Status**: Accepted
- **Date**: 2026-11-24
- **Author metadata**:
  - `actor_type`: `agent`
  - `actor_name`: `Antigravity`
  - `actor_version`: `Gemini`

## Context

`www.ourechoes.org` previously rendered a 25-word placeholder box while unauthenticated `/create` redirected immediately to login, generated fake approved starter messages, and lacked any guided setup completeness view or shareable funeral-service QR kit. Across memorial pages, headings overrode the serif font with `font-sans font-bold`, corner hydrangeas used hardcoded blue circles, galleries cropped images into squares, cards flipped on 3D `rotateY`, and desktop navigation stayed collapsed in a mobile drawer.

## Decision

1. **Landing & Platform Conversion (`ECHO-40`)**:
   - `components/marketing/platform-landing-page.tsx` renders a calm 7-section editorial conversion page with inline `"Who are we remembering?"` intake, interactive memorial preview & palette switcher (`components/marketing/interactive-memorial-preview.tsx`), service/reception guide, reconnected `OriginStoryModule`, four guarantees, FAQ, and signed-in `"Your Memorial Spaces"` strip.
   - Added `/for-services` campaign route and cleaned up `/our-story` duplicate copy.
   - Memorial footer links to canonical platform pages carry `?from=<slug>`, displaying `<MemorialReturnBanner />` on `www.ourechoes.org` so visitors return cleanly.

2. **Pre-Auth Create Flow, First-Run Setup, Preview & Share Kit (`ECHO-41`)**:
   - Unauthenticated `/create` renders `<PreAuthCreateIntake />` with auto-suggested subdomains (`lib/create-flow/slug-suggestions.mjs`) and optional cropped portrait persistence across login via `sessionStorage`; `<CreateSiteForm />` removes the fake approved starter message insert and uploads the staged portrait post-creation.
   - Added `<GettingReadyChecklist />` (`computeSiteCompleteness`) to `/admin` and `/admin/site-setup`, progressive `<details>` sections in `MemorialBasicsEditor`, and **Preview as Visitor** (`oe_preview_visitor` cookie via `enterVisitorPreviewAction` / `exitVisitorPreviewAction`).
   - Publishing via `PublishStateCard` opens `<ShareServiceKitModal />` with pre-written WhatsApp/SMS & Email copy, self-contained print-ready QR code SVG/PNG downloads (`lib/qr/qr-svg.mjs`), and a reusable HMAC-signed Family Invite link (`/join-family?token=...`, `lib/invites/family-invite-core.mjs`) granting `is_family = true` access and auto-approval.

3. **Visual System & Compose-First Contribution UX (`ECHO-43`)**:
   - Loaded `Cormorant_Garamond` + `Plus_Jakarta_Sans` + `Geist_Mono` via `next/font/google`, removed `font-sans font-bold` hero overrides, converted `HydrangeaDecoration` to palette-aware `currentColor` line-art with a `show_botanical_motifs` toggle in `SiteSettingsEditor`, gave platform/admin chrome crisp `data-surface="platform"` / stone styling, replaced `rotateY` card flips with cross-dissolves (`prefers-reduced-motion` safe), moved `GalleryGrid` to natural-aspect archival layout, and exposed inline desktop navigation + *My Memorials* switcher in `HeaderClient`.
   - `/contribute` now allows unauthenticated guests to compose first with `sessionStorage` draft preservation before inline sign-in prompts, removes debug `Site context:` strings and dead-end `/platform-admin` links from `Memorial Admin` queues, removes bold abuse warnings from memorial footers, aligns video limit to 50MB (`lib/media/client-image-prep-core.mjs`), converts `.heic`/`.heif` images (`app/api/media/convert-heic/route.ts`), and strips EXIF/GPS metadata client-side prior to upload (`lib/media/client-image-prep.ts`).

## Consequences

- Bereaved organizers get an empathetic end-to-end journey from homepage through memorial publishing and printable funeral-program QR distribution.
- Contributor photos no longer retain raw camera GPS coordinates and iPhone `.heic` photos convert cleanly across Chrome and Android.
- Per-site `family_invite_version` in `site_settings` allows `Memorial Admin` stewards to rotate/invalidate older Family Invite links at any time.

## Links

- [Architecture](../architecture/ARCHITECTURE.md)
- [CHANGELOG](../memory/CHANGELOG.md)
- [Execution Plan](../plans/our-echoes-multisite-plan.md)
