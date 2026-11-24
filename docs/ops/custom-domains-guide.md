# Custom Domains Guide (`ECHO-20`)

Memorial Admins can connect a custom hostname (such as `peter.tudhopenelson.com` or `rememberingjohn.com`) to their memorial site while keeping `<slug>.ourechoes.org` as an always-available fallback.

## Environment Variables (Vercel / Server)

Configure these on the `our-echoes` Vercel project (`prj_EzlYfd8UwsFsFvafrpSPZ6PCPxq8`):

- `VERCEL_AUTH_TOKEN`: Vercel API token scoped to the `sequaint` team (`team_AOEM7vuMFtJzszNLjJ7UtgIR`).
- `VERCEL_PROJECT_ID`: `prj_EzlYfd8UwsFsFvafrpSPZ6PCPxq8`
- `VERCEL_TEAM_ID`: `team_AOEM7vuMFtJzszNLjJ7UtgIR`
- `AUTH_HANDOFF_SECRET` *(optional)*: Dedicated 32+ char secret for AES-256-GCM custom-domain auth handoff tokens (falls back to `SUPABASE_SERVICE_ROLE_KEY`).

When `VERCEL_AUTH_TOKEN` / `VERCEL_PROJECT_ID` are absent in local dev, `createVercelDomainsAdapter` enters `local_fallback` mode and displays preview DNS records without calling the Vercel API.

## Connecting a Domain (Memorial Admin)

1. Open **Site Settings** (`/admin/site-settings`) on the memorial's `<slug>.ourechoes.org` workspace.
2. Under **Custom Domains**, enter the hostname (for example `memories.example.com`) and click **Add domain**.
3. Configure the DNS records shown in the panel at your DNS provider:
   - **Subdomains** (e.g. `peter.tudhopenelson.com`): `CNAME` record pointing to `cname.vercel-dns.com` (disable orange-cloud proxy if using Cloudflare during initial TLS issuance, or verify TXT challenge).
   - **Apex domains** (e.g. `example.com`): `A` record pointing to `76.76.21.21`.
   - **TXT verification** (when requested by Vercel): add the exact TXT record name and value shown.
4. Click **Verify DNS**. Status progresses from `pending_dns` → `verifying` → `active` ("Live").
5. Optionally click **Set as primary** on a live domain. When a live domain is marked primary:
   - Public `GET`/`HEAD` requests to `<slug>.ourechoes.org` permanently redirect (`308`) to `https://<primary-domain>`.
   - `/admin/*`, `/api/*`, `/auth/*`, and `/platform-admin/*` stay accessible on `<slug>.ourechoes.org`.

## Authentication on Custom Domains

Supabase Auth redirect allowlists do not allow arbitrary third-party wildcards. Instead, custom domains bounce auth callbacks through `www.ourechoes.org/auth/callback`, which mints a short-lived (60s), single-host, AES-256-GCM + HMAC-SHA256 handoff token and redirects to `https://<custom-domain>/auth/handoff` to establish a host-only session cookie.

## Platform Admin Governance

Platform Owners and Platform Admins can view, force-reverify, or detach any connected custom domain across all sites at `/platform-admin/domains`. Removing a domain deletes it from both `public.site_domains` and the Vercel project, immediately restoring subdomain-only serving.
