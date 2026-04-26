import Link from "next/link"
import { redirect } from "next/navigation"
import { MemorialBasicsEditor } from "@/components/admin/memorial-basics-editor"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { memorialDisplayName } from "@/lib/site-display/memorial-display-name"
import { hasMemorialManagementRole, hasPlatformManagementRole } from "@/lib/authz/memberships"
import { createClient } from "@/lib/supabase/server"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import { ArrowRight, Clock, GalleryHorizontal, MessageSquare, Upload } from "lucide-react"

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

  const memorialBasics = await getMemorialBasics(siteContext.site.id)
  const memorialName = memorialDisplayName({
    memorialName: memorialBasics.memorialName,
    fallbackSiteName: siteContext.site.name,
    slug: siteContext.site.slug,
  })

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
  ]

  return (
    <div className="space-y-6">
      <div className="pl-12 md:pl-0">
        <h1 className="text-2xl font-semibold text-primary md:text-3xl">Memorial Setup</h1>
        <p className="text-muted-foreground">
          Memorial: <span className="font-medium">{memorialName}</span> (
          <span className="font-mono">{siteContext.site.slug}.ourechoes.org</span>)
        </p>
      </div>

      <MemorialBasicsEditor
        siteId={siteContext.site.id}
        siteSlug={siteContext.site.slug}
        initial={memorialBasics}
      />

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

    </div>
  )
}
