import { redirect } from "next/navigation"
import { CustomDomainsEditor } from "@/components/admin/custom-domains-editor"
import { SiteSettingsEditor } from "@/components/admin/site-settings-editor"
import { PaletteEditor } from "@/components/admin/palette-editor"
import { PrivacyAccessCard } from "@/components/admin/privacy-access-card"
import { Card, CardContent } from "@/components/ui/card"
import { hasMemorialManagementRole, hasPlatformManagementRole } from "@/lib/authz/memberships"
import { listSiteDomains } from "@/lib/domains/resolve-custom-domain"
import { createClient } from "@/lib/supabase/server"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { memorialDisplayName } from "@/lib/site-display/memorial-display-name"
import { getSiteTheme } from "@/lib/site-theme/site-theme"
import { getSitePrivacySettings } from "@/lib/privacy/site-access"

export const dynamic = "force-dynamic"

export default async function SiteSettingsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect("/auth/login?redirect=/admin/site-settings")
  }

  const siteContext = await resolveCurrentSite()
  const site = siteContext.site
  if (!site) {
    return (
      <div className="space-y-6">
        <div className="pl-12 md:pl-0">
          <h1 className="text-2xl font-semibold text-primary md:text-3xl">Site Settings</h1>
        </div>
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            No active site. Open this page from a memorial subdomain (e.g.{" "}
            <span className="font-mono">name.OurEchoes.org/admin/site-settings</span>) or with{" "}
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

  const [basics, currentTheme, privacySettings, initialDomains] = await Promise.all([
    getMemorialBasics(site.id),
    getSiteTheme(site.id),
    getSitePrivacySettings(site.id),
    listSiteDomains(site.id),
  ])
  const memorialName = memorialDisplayName({
    memorialName: basics.memorialName,
    fallbackSiteName: site.name,
    slug: site.slug,
  })

  return (
    <div className="space-y-8">
      <div className="pl-12 md:pl-0">
        <h1 className="text-2xl font-semibold text-primary md:text-3xl">Site Settings</h1>
        <p className="text-muted-foreground">
          Configure privacy, custom domains, presentation, and palette for{" "}
          <span className="font-medium">{memorialName}</span>.
        </p>
      </div>

      <PrivacyAccessCard siteId={site.id} initial={privacySettings} />

      <CustomDomainsEditor
        siteId={site.id}
        siteSlug={site.slug}
        initialDomains={initialDomains}
      />

      <PaletteEditor siteId={site.id} siteSlug={site.slug} initialTheme={currentTheme} />

      <SiteSettingsEditor siteId={site.id} />
    </div>
  )
}
