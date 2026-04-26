import { redirect } from "next/navigation"
import { headers } from "next/headers"
import Link from "next/link"
import { PlatformAdminSidebar } from "@/components/admin/platform-admin-sidebar"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { getPlatformRolesForUser, hasPlatformManagementRole } from "@/lib/authz/memberships"
import { filterManageableMemorialSites, getAccessibleSitesForUser } from "@/lib/authz/user-sites"
import { createClient } from "@/lib/supabase/server"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { memorialDisplayName } from "@/lib/site-display/memorial-display-name"
import { getTenantRequestContextFromHeaders } from "@/lib/tenancy/request-context"
import { getSiteOrigin } from "@/lib/env/site-origin"

export default async function PlatformAdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/auth/login?redirect=/platform-admin")
  }

  const headerStore = await headers()
  const requestContext = getTenantRequestContextFromHeaders(headerStore)
  const tenantHostSlug = requestContext.scope === "tenant" ? requestContext.tenantSlug : null

  // /platform-admin/* is canonical-host only. On a tenant host, redirect platform
  // admins back to the canonical host's platform shell so they don't end up in
  // a confusing "platform admin scoped to one site" state.
  if (tenantHostSlug) {
    // If they happen to also be platform manager, send them to canonical;
    // memorial-only users get a friendly "no platform access" page below.
    const isPlatformManager = await hasPlatformManagementRole(supabase, user.id)
    if (isPlatformManager) {
      redirect(`${getSiteOrigin()}/platform-admin`)
    }
  }

  const isPlatformManager = await hasPlatformManagementRole(supabase, user.id)
  if (!isPlatformManager) {
    const { memorialMemberships } = await getAccessibleSitesForUser(supabase, user.id)
    const manageable = filterManageableMemorialSites(memorialMemberships)
    const manageableWithNames = await Promise.all(
      manageable.map(async (site) => {
        const basics = await getMemorialBasics(site.site_id)
        return {
          slug: site.slug,
          memorialName: memorialDisplayName({
            memorialName: basics.memorialName,
            fallbackSiteName: site.name,
            slug: site.slug,
          }),
        }
      }),
    )
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-secondary/20 p-6">
        <Card className="max-w-xl">
          <CardHeader>
            <CardTitle>You don&apos;t have platform access</CardTitle>
            <CardDescription>
              <span className="font-mono">/platform-admin</span> is for OurEchoes.org Platform Owners and Platform
              Admins only. If you manage a memorial, open admin from your memorial subdomain.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {manageable.length > 0 ? (
              <div>
                <p className="text-muted-foreground">Open memorial admin for:</p>
                <ul className="mt-2 space-y-2">
                  {manageableWithNames.map((site) => (
                    <li key={site.slug}>
                      <Link
                        href={`https://${site.slug}.ourechoes.org/admin`}
                        className="font-medium text-primary underline underline-offset-4"
                      >
                        {site.memorialName} ({site.slug}.ourechoes.org/admin)
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-muted-foreground">You don&apos;t currently manage any memorial sites.</p>
            )}
            <Button asChild variant="outline">
              <Link href="/">Back to site</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const platformRoles = await getPlatformRolesForUser(supabase, user.id)
  const role: "platform_owner" | "platform_admin" = platformRoles.includes("platform_owner")
    ? "platform_owner"
    : "platform_admin"

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle()

  const sidebarUser = {
    name: (profile?.full_name as string | null | undefined) ?? null,
    email: user.email ?? null,
    role,
  }

  return (
    <div className="flex min-h-screen w-full min-w-0">
      <PlatformAdminSidebar user={sidebarUser} />
      <main className="flex min-h-screen min-w-0 flex-1 flex-col bg-secondary/20">
        <div className="box-border w-full min-w-0 max-w-full flex-1 px-5 py-6 pt-6 pb-12 sm:px-6 md:px-8 md:py-8 lg:px-12 xl:px-14">
          {children}
        </div>
      </main>
    </div>
  )
}
