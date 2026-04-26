import { redirect } from "next/navigation"
import { headers } from "next/headers"
import Link from "next/link"
import { AdminSidebar } from "@/components/admin/admin-sidebar"
import { HeaderWrapper } from "@/components/header-wrapper"
import { Footer } from "@/components/footer"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  filterManageableMemorialSites,
  getAccessibleSitesForUser,
} from "@/lib/authz/user-sites"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { getTenantRequestContextFromHeaders } from "@/lib/tenancy/request-context"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { memorialDisplayName } from "@/lib/site-display/memorial-display-name"
import type { MemorialRole } from "@/lib/authz/roles"

function memorialAdminUrlForSlug(slug: string, host: string | null): string {
  // host like "localhost:3000" or "ourechoes.org" or "<slug>.ourechoes.org"
  const cleanHost = (host ?? "ourechoes.org").replace(/^https?:\/\//, "")
  // Strip a leading subdomain if we're already on a tenant host so we end up
  // with the bare canonical host before re-adding the slug.
  const parts = cleanHost.split(".")
  const isLocalhost = cleanHost.startsWith("localhost") || cleanHost.endsWith(".localhost")
  let baseHost = cleanHost
  if (isLocalhost) {
    // For localhost we always want exactly "localhost[:port]"
    const [hostnamePart, portPart] = cleanHost.split(":")
    const hostnameParts = hostnamePart.split(".")
    const port = portPart ? `:${portPart}` : ""
    baseHost = `localhost${port}`
    return `http://${slug}.${baseHost}/admin`
  }
  // Production: keep canonical apex (last 2 labels) as the base
  if (parts.length > 2) {
    baseHost = parts.slice(-2).join(".")
  }
  return `https://${slug}.${baseHost}/admin`
}

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/auth/login?redirect=/admin")
  }

  const { isPlatformManager, memorialMemberships } = await getAccessibleSitesForUser(
    supabase,
    user.id,
  )
  const manageableMemorial = filterManageableMemorialSites(memorialMemberships)

  if (!isPlatformManager && manageableMemorial.length === 0) {
    redirect("/")
  }

  const headerStore = await headers()
  const requestContext = getTenantRequestContextFromHeaders(headerStore)
  const tenantHostSlug = requestContext.scope === "tenant" ? requestContext.tenantSlug : null
  const currentHost = headerStore.get("x-forwarded-host") ?? headerStore.get("host")

  // Canonical host: /admin is not the right place to do memorial-scoped work.
  // Show a memorial picker that links to the correct tenant host (works both
  // locally with `*.localhost` and in production with `*.ourechoes.org`).
  if (!tenantHostSlug) {
    let rawPickerSites: { id: string | null; slug: string; name: string | null }[] = []
    if (isPlatformManager) {
      try {
        const admin = createAdminClient()
        const { data } = await admin
          .from("sites")
          .select("id, slug, name, is_active, created_at")
          .order("created_at", { ascending: false })
        rawPickerSites = (data ?? [])
          .filter((s) => s.is_active !== false)
          .map((s) => ({ id: s.id as string, slug: s.slug as string, name: (s.name as string | null) ?? null }))
      } catch {
        rawPickerSites = []
      }
    } else {
      rawPickerSites = manageableMemorial.map((s) => ({ id: s.site_id, slug: s.slug, name: s.name }))
    }

    // Resolve the user-facing memorial name for each site (memorialName from
    // site_settings, falling back to internal sites.name then slug).
    const pickerSites = await Promise.all(
      rawPickerSites.map(async (s) => {
        const basics = s.id ? await getMemorialBasics(s.id) : null
        return {
          slug: s.slug,
          memorialName: memorialDisplayName({
            memorialName: basics?.memorialName ?? null,
            fallbackSiteName: s.name,
            slug: s.slug,
          }),
        }
      }),
    )

    return (
      <div className="flex min-h-screen flex-col">
        <HeaderWrapper />
        <main className="flex flex-1 items-center justify-center bg-secondary/20 p-6">
        <Card className="max-w-xl">
          <CardHeader>
            <CardTitle>Pick a memorial to administer</CardTitle>
            <CardDescription>
              Memorial admin runs on each memorial&apos;s own subdomain. Choose a memorial below to open its
              admin on the correct host.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {pickerSites.length === 0 ? (
              <p className="text-muted-foreground">No memorial sites available.</p>
            ) : (
              <ul className="space-y-2">
                {pickerSites.map((site) => {
                  const url = memorialAdminUrlForSlug(site.slug, currentHost)
                  return (
                    <li key={site.slug} className="flex items-center justify-between gap-3">
                      <div>
                        <p className="font-medium text-foreground">{site.memorialName}</p>
                        <p className="font-mono text-xs text-muted-foreground">{url}</p>
                      </div>
                      <Button asChild size="sm" variant="outline">
                        <a href={url}>Open admin</a>
                      </Button>
                    </li>
                  )
                })}
              </ul>
            )}
            {isPlatformManager ? (
              <p className="text-xs text-muted-foreground">
                Looking for platform-wide admin?{" "}
                <Link href="/platform-admin" className="text-primary underline underline-offset-4">
                  Open Platform Admin
                </Link>
                .
              </p>
            ) : null}
          </CardContent>
        </Card>
        </main>
        <Footer />
      </div>
    )
  }

  // Determine the user's role on the active tenant site (if any) for display.
  const activeMembership = tenantHostSlug
    ? memorialMemberships.find((m) => m.slug === tenantHostSlug)
    : undefined
  const memorialRoleRank: Record<MemorialRole, number> = {
    memorial_owner: 3,
    memorial_admin: 2,
    contributor: 1,
  }
  // If multiple roles for the same site exist (shouldn't, but defensively),
  // prefer the highest-ranked label.
  const sameSiteMemberships = tenantHostSlug
    ? memorialMemberships.filter((m) => m.slug === tenantHostSlug)
    : []
  const bestRole = sameSiteMemberships
    .map((m) => m.role)
    .sort((a, b) => memorialRoleRank[b] - memorialRoleRank[a])[0]
    ?? activeMembership?.role
    ?? null

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle()

  const sidebarUser = {
    name: (profile?.full_name as string | null | undefined) ?? null,
    email: user.email ?? null,
    memorialRole: bestRole,
    isPlatformManager,
  }

  // Resolve the memorial display name for the active tenant so the sidebar's
  // "Active site" block shows what visitors see (e.g. "Alex Ander Rutherford")
  // instead of the internal `sites.name` label.
  const activeSiteContext = await resolveCurrentSite()
  const activeMemorialName = activeSiteContext.site
    ? memorialDisplayName({
        memorialName: (await getMemorialBasics(activeSiteContext.site.id)).memorialName,
        fallbackSiteName: activeSiteContext.site.name,
        slug: activeSiteContext.site.slug,
      })
    : null

  return (
    <div className="flex min-h-screen w-full min-w-0">
      <AdminSidebar
        isPlatformManager={isPlatformManager}
        tenantHostSlug={tenantHostSlug}
        activeMemorialName={activeMemorialName}
        user={sidebarUser}
      />
      <main className="flex min-h-screen min-w-0 flex-1 flex-col bg-secondary/20">
        <div className="box-border w-full min-w-0 max-w-full flex-1 px-5 py-6 pt-6 pb-12 sm:px-6 md:px-8 md:py-8 lg:px-12 xl:px-14">
          {children}
        </div>
      </main>
    </div>
  )
}
