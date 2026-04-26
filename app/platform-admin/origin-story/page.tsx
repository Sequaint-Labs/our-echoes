import Link from "next/link"
import { redirect } from "next/navigation"
import { ScrollText } from "lucide-react"
import { OriginStoryEditor } from "@/components/admin/origin-story-editor"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { hasPlatformManagementRole } from "@/lib/authz/memberships"
import { getOriginStoryContent } from "@/lib/origin-story/content"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { memorialDisplayName } from "@/lib/site-display/memorial-display-name"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"

export const dynamic = "force-dynamic"

type SiteOption = { id: string; slug: string; name: string | null }

async function loadSites(): Promise<SiteOption[]> {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from("sites")
    .select("id, slug, name")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
  if (error) {
    throw new Error(`Failed to list sites: ${error.message}`)
  }
  return (data ?? []) as SiteOption[]
}

export default async function PlatformOriginStoryPage(
  props: PageProps<"/platform-admin/origin-story">,
) {
  const searchParams = await props.searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect("/auth/login?redirect=/platform-admin/origin-story")
  }
  const isPlatformManager = await hasPlatformManagementRole(supabase, user.id)
  if (!isPlatformManager) {
    redirect("/platform-admin")
  }

  const requestedSlug = typeof searchParams?.site === "string" ? searchParams.site : null
  const sites = await loadSites()
  const sitesWithMemorial = await Promise.all(
    sites.map(async (site) => {
      const basics = await getMemorialBasics(site.id)
      return {
        ...site,
        memorialName: memorialDisplayName({
          memorialName: basics.memorialName,
          fallbackSiteName: site.name,
          slug: site.slug,
        }),
      }
    }),
  )
  const selected = requestedSlug
    ? sitesWithMemorial.find((s) => s.slug === requestedSlug) ?? null
    : null
  const originStory = selected ? await getOriginStoryContent(selected.id) : null

  return (
    <div className="space-y-6">
      <div className="pl-12 md:pl-0">
        <h1 className="text-2xl md:text-3xl font-semibold text-primary">Origin Story Governance</h1>
        <p className="text-muted-foreground">
          Platform-managed mission copy and per-surface visibility controls (off / light / full). Choose a
          memorial site to edit its origin-story settings.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ScrollText className="h-5 w-5 text-primary" />
            Pick a site
          </CardTitle>
          <CardDescription>
            Origin-story copy is stored per-site so each memorial can host its own framing. Most platforms
            should keep these aligned across sites.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {sitesWithMemorial.length === 0 ? (
            <p className="text-sm text-muted-foreground">No memorial sites yet.</p>
          ) : (
            <ul className="grid gap-2 md:grid-cols-2">
              {sitesWithMemorial.map((site) => {
                const isSelected = selected?.id === site.id
                return (
                  <li key={site.id}>
                    <Link
                      href={`/platform-admin/origin-story?site=${encodeURIComponent(site.slug)}`}
                      className={`block rounded-md border px-3 py-2 text-sm transition-colors ${
                        isSelected
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border hover:border-primary/40 hover:bg-secondary/40"
                      }`}
                    >
                      <p className="font-medium">{site.memorialName}</p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {site.slug}.ourechoes.org
                      </p>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {selected && originStory ? (
        <OriginStoryEditor
          siteId={selected.id}
          siteSlug={selected.slug}
          initialContent={originStory}
        />
      ) : (
        <Card>
          <CardContent className="p-5 text-sm text-muted-foreground">
            Select a memorial site above to edit its origin-story settings.
          </CardContent>
        </Card>
      )}
    </div>
  )
}
