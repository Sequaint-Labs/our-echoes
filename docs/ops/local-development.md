# Local Development URLs

OurEchoes.org uses host-based routing to distinguish the canonical platform
surface from individual memorial tenants. The same convention applies in
local development.

## URL conventions

| URL | Scope | Auth required |
| --- | ----- | -------------- |
| `http://localhost:3000` | Public storefront / canonical platform | none |
| `http://localhost:3000/platform-admin` | Platform Admin shell (global) | Platform Owner / Platform Admin |
| `http://localhost:3000/platform-admin/users` | Platform user management | Platform Owner / Platform Admin |
| `http://<slug>.localhost:3000` | Tenant memorial site (e.g. `peter.localhost:3000`) | varies |
| `http://<slug>.localhost:3000/admin` | Memorial Admin shell for that tenant | Memorial Owner / Admin (or Platform staff) |

`*.localhost` resolves to `127.0.0.1` on most modern operating systems with no
hosts-file editing required (Chrome, Safari, Firefox, and Node all honor it).
The proxy in `proxy.ts` extracts the leftmost label as the tenant slug and
populates the same headers (`x-ourechoes-routing-scope`,
`x-ourechoes-tenant-slug`, `x-ourechoes-resolved-host`) that production uses.

## Production analogues

| Local | Production |
| ----- | ---------- |
| `localhost:3000` | `ourechoes.org` |
| `localhost:3000/platform-admin` | `ourechoes.org/platform-admin` |
| `peter.localhost:3000` | `peter.ourechoes.org` |
| `peter.localhost:3000/admin` | `peter.ourechoes.org/admin` |

## Notes

- Bare `localhost`, `127.0.0.1`, and `::1` always resolve to platform scope.
  They never extract a tenant slug.
- Reserved labels (`www`, `admin`, `api`) are not valid tenant slugs and fall
  back to platform scope. In production this redirects to the canonical host;
  in local dev the redirect is suppressed so you don't get bounced to
  `https://ourechoes.org`.
- A platform admin who lands on `/admin` on the canonical host is redirected
  to `/platform-admin`. A memorial-only user lands on a friendly notice page
  pointing them at their tenant subdomain.
- A platform admin who lands on `/platform-admin` from a tenant host is
  redirected back to `https://ourechoes.org/platform-admin`. Memorial-only
  users see a "no platform access" notice.
