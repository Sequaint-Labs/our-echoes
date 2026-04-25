import Link from "next/link"
import { redirect } from "next/navigation"
import { LayoutVersionEditor } from "@/components/admin/layout-version-editor"
import { OriginStoryEditor } from "@/components/admin/origin-story-editor"
import { ThemeAssignmentEditor } from "@/components/admin/theme-assignment-editor"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  getLayoutVersionCatalogItems,
  getResolvedLayoutVersionForSite,
} from "@/lib/layouts/layout-version-catalog"
import { getOriginStoryContent } from "@/lib/origin-story/content"
import { hasMemorialManagementRole, hasPlatformManagementRole } from "@/lib/authz/memberships"
import { createClient } from "@/lib/supabase/server"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import { getResolvedThemeForSite, getThemeCatalogItems } from "@/lib/themes/theme-catalog"
import { ArrowRight, Clock, GalleryHorizontal, MessageSquare, Settings, Upload } from "lucide-react"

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

  const [themeCatalog, resolvedTheme, layoutVersionCatalog, resolvedLayoutVersion, originStory] = await Promise.all([
    getThemeCatalogItems(),
    getResolvedThemeForSite(siteContext.site.id),
    getLayoutVersionCatalogItems(),
    getResolvedLayoutVersionForSite(siteContext.site.id),
    getOriginStoryContent(siteContext.site.id),
  ])

  const siteQuery = `?site=${encodeURIComponent(siteContext.site.slug)}`
  const sections = [
    {
      title: "Upload gallery photos and videos",
      description: "Open the contributor upload form with this site context pre-selected.",
      href: `/contribute${siteQuery}`,
      icon: Upload,
      cta: "Open upload flow",
    },
    {
      title: "Edit timeline events",
      description: "Review seeded timeline milestones and adjust titles, dates, and media links.",
      href: `/admin/timeline${siteQuery}`,
      icon: Clock,
      cta: "Open timeline editor",
    },
    {
      title: "Review tribute messages",
      description: "Moderate and edit the seeded message content for this memorial.",
      href: `/admin/messages${siteQuery}`,
      icon: MessageSquare,
      cta: "Open messages",
    },
    {
      title: "Review gallery moderation",
      description: "Approve, reject, or update uploaded media for this memorial site.",
      href: `/admin/media${siteQuery}`,
      icon: GalleryHorizontal,
      cta: "Open media moderation",
    },
    {
      title: "Adjust memorial settings",
      description: "Edit site settings including memorial name, dates, and about summary values.",
      href: `/admin${siteQuery}`,
      icon: Settings,
      cta: "Open dashboard settings",
    },
  ]

  return (
    <div className="space-y-6">
      <div className="pl-12 md:pl-0">
        <h1 className="text-2xl font-semibold text-primary md:text-3xl">Memorial Setup</h1>
        <p className="text-muted-foreground">
          Site: <span className="font-medium">{siteContext.site.name}</span> (
          <span className="font-mono">{siteContext.site.slug}.ourechoes.org</span>)
        </p>
        <p className="text-sm text-muted-foreground">
          Active theme: <span className="font-medium">{resolvedTheme.theme.display_name}</span>
          {resolvedTheme.pinned ? " (pinned)" : " (unpinned)"}
        </p>
        <p className="text-sm text-muted-foreground">
          Active layout version: <span className="font-medium">{resolvedLayoutVersion.version.display_name}</span>
          {resolvedLayoutVersion.pinned ? " (pinned)" : " (unpinned)"}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {sections.map((section) => (
          <Card key={section.title}>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-lg">
                <section.icon className="h-4 w-4" />
                {section.title}
              </CardTitle>
              <CardDescription>{section.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="outline" className="w-full justify-between">
                <Link href={section.href}>
                  {section.cta}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      <ThemeAssignmentEditor
        siteId={siteContext.site.id}
        siteSlug={siteContext.site.slug}
        themes={themeCatalog}
        currentThemeKey={resolvedTheme.theme.key}
        currentPinned={resolvedTheme.pinned}
      />

      <LayoutVersionEditor
        siteId={siteContext.site.id}
        siteSlug={siteContext.site.slug}
        versions={layoutVersionCatalog}
        currentVersionKey={resolvedLayoutVersion.version.key}
        currentPinned={resolvedLayoutVersion.pinned}
        rollbackAvailable={resolvedLayoutVersion.rollbackAvailable}
        previousVersionDisplayName={resolvedLayoutVersion.previousVersion?.display_name ?? null}
      />

      {canManagePlatform ? (
        <OriginStoryEditor
          siteId={siteContext.site.id}
          siteSlug={siteContext.site.slug}
          initialContent={originStory}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Origin Story Governance</CardTitle>
            <CardDescription>
              Platform Owner/Admin access is required to edit mission copy and visibility controls.
            </CardDescription>
          </CardHeader>
        </Card>
      )}
    </div>
  )
}
