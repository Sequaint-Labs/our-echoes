import Link from "next/link"
import { Card, CardContent } from "@/components/ui/card"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { memorialDisplayName } from "@/lib/site-display/memorial-display-name"
import { TimelineEditorClient } from "./timeline-editor-client"

export const dynamic = "force-dynamic"

export default async function TimelineEditorPage(props: PageProps<"/admin/timeline">) {
  const searchParams = await props.searchParams
  const siteContext = await resolveCurrentSite(searchParams)
  const site = siteContext.site

  if (!site) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">
          No active site. Open this page from a memorial subdomain (e.g.{" "}
          <span className="font-mono">name.ourechoes.org/admin/timeline</span>) or with{" "}
          <span className="font-mono">?site=&lt;slug&gt;</span> in local dev.{" "}
          <Link href="/admin" className="text-primary underline">Back to admin</Link>.
        </CardContent>
      </Card>
    )
  }

  const basics = await getMemorialBasics(site.id)
  const memorialName = memorialDisplayName({
    memorialName: basics.memorialName,
    fallbackSiteName: site.name,
    slug: site.slug,
  })

  return <TimelineEditorClient siteId={site.id} siteName={memorialName} />
}
