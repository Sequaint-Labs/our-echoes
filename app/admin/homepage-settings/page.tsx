import { redirect } from "next/navigation"
import { SiteSettingsEditor } from "@/components/admin/site-settings-editor"
import { Card, CardContent } from "@/components/ui/card"
import { hasMemorialManagementRole, hasPlatformManagementRole } from "@/lib/authz/memberships"
import { createClient } from "@/lib/supabase/server"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { memorialDisplayName } from "@/lib/site-display/memorial-display-name"

export const dynamic = "force-dynamic"

export default async function HomepageSettingsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect("/auth/login?redirect=/admin/homepage-settings")
  }

  const siteContext = await resolveCurrentSite()
  const site = siteContext.site
  if (!site) {
    return (
      <div className="space-y-6">
        <div className="pl-12 md:pl-0">
          <h1 className="text-2xl font-semibold text-primary md:text-3xl">Homepage Settings</h1>
        </div>
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            No active site. Open this page from a memorial subdomain (e.g.{" "}
            <span className="font-mono">name.ourechoes.org/admin/homepage-settings</span>) or with{" "}
            <span className="font-mono">?site=&lt;slug&gt;</span> in local dev.
          </CardContent>
        </Card>
      </div>
    )
  }

  const [canManagePlatform, canManageMemorial] = await Promise.all([
    hasPlatformManagementRole(supabase, user.id),
    hasMemorialManagementRole(supabase, user.id, site.id),
  ])

  if (!canManagePlatform && !canManageMemorial) {
    redirect("/admin")
  }

  const basics = await getMemorialBasics(site.id)
  const memorialName = memorialDisplayName({
    memorialName: basics.memorialName,
    fallbackSiteName: site.name,
    slug: site.slug,
  })

  return (
    <div className="space-y-6">
      <div className="pl-12 md:pl-0">
        <h1 className="text-2xl font-semibold text-primary md:text-3xl">Homepage Settings</h1>
        <p className="text-muted-foreground">
          Configure how the recent memories section behaves on{" "}
          <span className="font-medium">{memorialName}</span>.
        </p>
      </div>

      <SiteSettingsEditor siteId={site.id} />
    </div>
  )
}
