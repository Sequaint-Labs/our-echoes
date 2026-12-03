# Peter Nelson Memorial Migration & Cutover Runbook (`ECHO-44`)

## Source & Target Infrastructure

| Role | GitHub | Vercel Project | Supabase Project |
| --- | --- | --- | --- |
| **Source (legacy)** | `tanzo-labs/peter-nelson-memorial` | `<legacy-vercel-project>` (`peter.tudhopenelson.com`) | `<source-project-ref>.supabase.co` |
| **Target (OurEchoes)** | `Sequaint-Labs/our-echoes` | `<our-echoes-vercel-project>` (`our-echoes`) | `<target-project-ref>.supabase.co` |

DNS for `tudhopenelson.com` is hosted on Cloudflare (`albert.ns.cloudflare.com`, `piper.ns.cloudflare.com`).

## Step 1: Apply Migrations & Verify Parity Code

1. Merge the `ECHO-20`/`ECHO-44` PR to `staging` and promote via Release PR to `main`.
2. Apply Supabase migrations to the target Supabase project:
   ```bash
   supabase db push
   ```
3. Confirm Vercel env vars on `our-echoes`:
   - `VERCEL_AUTH_TOKEN`
   - `VERCEL_PROJECT_ID`
   - `VERCEL_TEAM_ID`

## Step 2: Dry-Run & Execute Data Copy

1. Dry-run first (reads source & target, writes nothing):
   ```bash
   SOURCE_SUPABASE_URL="https://<source-project-ref>.supabase.co" \
   SOURCE_SUPABASE_SERVICE_ROLE_KEY="..." \
   SOURCE_POSTGRES_URL="postgresql://..." \
   TARGET_SUPABASE_URL="https://<target-project-ref>.supabase.co" \
   TARGET_SUPABASE_SERVICE_ROLE_KEY="..." \
   node scripts/ops/migrate-peter-memorial.mjs --dry-run
   ```
2. Review the printed reconciliation table, then apply:
   ```bash
   SOURCE_SUPABASE_URL="https://<source-project-ref>.supabase.co" \
   SOURCE_SUPABASE_SERVICE_ROLE_KEY="..." \
   SOURCE_POSTGRES_URL="postgresql://..." \
   TARGET_SUPABASE_URL="https://<target-project-ref>.supabase.co" \
   TARGET_SUPABASE_SERVICE_ROLE_KEY="..." \
   node scripts/ops/migrate-peter-memorial.mjs --apply --stage-domain
   ```

## Step 3: Verify Parity on `https://peter.ourechoes.org`

Before touching DNS or Vercel domain assignment, verify on `https://peter.ourechoes.org`:
- Oval hero portrait loads from the target `memorial-media` storage bucket (not `/peter-nelson-hero.png`).
- About page (`/about`) displays the square portrait (`about_image_url`), birth/death dates (`14 June 1952 - 24 March 2026`), *Build Me a Son* poem card with `General Douglas MacArthur` attribution, *Beloved Family* section (Elaine, Bryan, Nadine, John), and *Celebration of Life* card.
- Footer shows *"A tribute by Elaine, Bryan, Nadine, and John. Made with love."*
- *"The Time Has Come"* message link points to `https://peter.tudhopenelson.com/gallery?item=4f3f0c4d-8e8c-4a94-97d1-9290648b1cfd`.
- All photos, video thumbnails, `family_only` items (stored in private `memorial-family-media`), comments, hearts, existing password logins, and timeline events (including `house_move` and `14 June 1952`) match the legacy site.

## Step 4: Zero-Downtime Vercel Domain Cutover

Because both Vercel projects belong to the same Vercel team, Cloudflare DNS (`cname.vercel-dns.com`) does not need to change:
1. In the legacy `peter-nelson-memorial` Vercel project settings, remove `peter.tudhopenelson.com` (or move it via Vercel Team Domains transfer directly to `our-echoes`).
2. Immediately attach `peter.tudhopenelson.com` in `/admin/site-settings` on `peter.ourechoes.org`, click **Verify DNS**, and set it as **Primary**.
3. Confirm `https://peter.tudhopenelson.com` serves HTTPS with the OurEchoes deployment, `https://peter.ourechoes.org` redirects `308` to `https://peter.tudhopenelson.com` on public pages, and sign-in handoff works cleanly.

## Step 5: Soak & Retire Legacy Repo

1. Keep the legacy source Supabase project read-only during a 7–14 day soak window.
2. Delete/pause the legacy `peter-nelson-memorial` Vercel project.
3. Update `tanzo-labs/peter-nelson-memorial` README to point to `Sequaint-Labs/our-echoes` and archive the repository on GitHub.
