import Link from "next/link"
import { redirect } from "next/navigation"
import { Eye, Palette } from "lucide-react"
import { GettingReadyChecklist } from "@/components/admin/getting-ready-checklist"
import { MemorialBasicsEditor } from "@/components/admin/memorial-basics-editor"
import { PublishStateCard } from "@/components/admin/publish-state-card"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { enterVisitorPreviewAction } from "@/app/admin/actions/preview-visitor"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { memorialDisplayName } from "@/lib/site-display/memorial-display-name"
import { computeSiteCompleteness } from "@/lib/site-health/completeness"
import { hasMemorialManagementRole, hasPlatformManagementRole } from "@/lib/authz/memberships"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"

export default async function SiteSetupPage(props: PageProps<"/admin/site-setup">) {
  const searchParams = await props.searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/auth/login?redirect=/admin/site-setup")
  }

  const siteContext = await resolveCurrentSite(searchParams)

  if (!siteContext.site) {
    return (
      <div className="space-y-6">
        <div className="pl-12 md:pl-0">
          <h1 className="text-2xl font-semibold text-primary md:text-3xl">Memorial Setup</h1>
          <p className="text-muted-foreground">
            Site not found for slug{" "}
            <span className="font-medium">{siteContext.requestedSlug ?? "(none requested)"}</span>.
          </p>
        </div>
        <Card>
          <CardContent className="p-5 text-sm text-muted-foreground">
            Create a site from <Link href="/create" className="text-primary underline">/create</Link>, then return here
            with <code className="ml-1 rounded bg-secondary px-1 py-0.5">?site=your-slug</code>.
          </CardContent>
        </Card>
      </div>
    )
  }

  const [canManagePlatform, canManageMemorial] = await Promise.all([
    hasPlatformManagementRole(supabase, user.id),
    hasMemorialManagementRole(supabase, user.id, siteContext.site.id),
  ])

  if (!canManagePlatform && !canManageMemorial) {
    redirect("/admin")
  }

  const [memorialBasics, completeness] = await Promise.all([
    getMemorialBasics(siteContext.site.id),
    computeSiteCompleteness(siteContext.site.id, createAdminClient()),
  ])
  const memorialName = memorialDisplayName({
    memorialName: memorialBasics.memorialName,
    fallbackSiteName: siteContext.site.name,
    slug: siteContext.site.slug,
  })
  const previewAction = enterVisitorPreviewAction.bind(null, siteContext.site.slug)

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 pl-12 sm:flex-row sm:items-center sm:justify-between md:pl-0">
        <div>
          <h1 className="text-2xl font-semibold text-primary md:text-3xl">Memorial Setup</h1>
          <p className="text-muted-foreground">
            Memorial: <span className="font-medium">{memorialName}</span> (
            <span className="font-mono">{siteContext.site.slug}.OurEchoes.org</span>)
          </p>
        </div>
        <form action={previewAction}>
          <Button type="submit" variant="outline" size="sm">
            <Eye className="mr-1.5 h-4 w-4" />
            Preview as Visitor
          </Button>
        </form>
      </div>

      <GettingReadyChecklist completeness={completeness} siteSlug={siteContext.site.slug} compact />

      <PublishStateCard
        siteId={siteContext.site.id}
        siteSlug={siteContext.site.slug}
        memorialName={memorialName}
        initialPublished={Boolean(siteContext.site.published_at)}
        userEmail={user.email ?? null}
      />

      <MemorialBasicsEditor
        siteId={siteContext.site.id}
        siteSlug={siteContext.site.slug}
        initial={memorialBasics}
      />

      <Card className="border-gold/25 bg-muted/30">
        <CardContent className="flex items-start gap-3 p-4 text-sm">
          <Palette className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <div className="space-y-1">
            <p className="font-medium text-foreground">
              Make it feel personal — choose your colors
            </p>
            <p className="text-muted-foreground">
              Pick a preset palette or fine-tune individual colors for {memorialName}&apos;s
              memorial in{" "}
              <Link
                href={`/admin/site-settings?site=${siteContext.site.slug}`}
                className="font-medium text-primary underline underline-offset-4"
              >
                Site Settings
              </Link>
              .
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
