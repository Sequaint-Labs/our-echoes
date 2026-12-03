import type { Metadata } from "next"
import { createClient } from "@/lib/supabase/server"
import { TimelineView } from "@/components/timeline/timeline-view"
import { withLinkedMedia } from "@/lib/timeline-linked-media"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { resolveMemorialPageMetadata } from "@/lib/seo/memorial-metadata"

async function getTimelineEvents(siteId: string) {
  const supabase = await createClient()
  const { data: events } = await supabase
    .from("timeline_events")
    .select("*")
    .eq("site_id", siteId)
    .order("event_date", { ascending: true })

  return withLinkedMedia(supabase, events || [])
}

type TimelinePageProps = {
  searchParams?:
    | Promise<Record<string, string | string[] | undefined>>
    | Record<string, string | string[] | undefined>
}

export async function generateMetadata({ searchParams }: TimelinePageProps): Promise<Metadata> {
  return resolveMemorialPageMetadata("/timeline", searchParams)
}

export default async function TimelinePage({ searchParams }: TimelinePageProps) {
  const siteContext = await resolveCurrentSite(searchParams)
  const [events, basics] = await Promise.all([
    siteContext.site ? getTimelineEvents(siteContext.site.id) : Promise.resolve([]),
    getMemorialBasics(siteContext.site?.id ?? null),
  ])
  const personName = (basics.memorialName ?? siteContext.site?.name ?? "").trim()
  const firstName = personName.split(/\s+/)[0] || "this person"
  const possessive = firstName.endsWith("s") ? `${firstName}'` : `${firstName}'s`

  return (
    <div className="py-8 md:py-12">
      <div className="container mx-auto px-4">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-3xl md:text-4xl font-semibold text-primary mb-2">
            Timeline
          </h1>
          <p className="text-muted-foreground max-w-2xl mx-auto">
            {personName
              ? `Dates, places, and milestones from ${possessive} life`
              : "Dates, places, and milestones remembered in order"}
          </p>
        </div>
        
        {/* Timeline */}
        <TimelineView events={events} />
      </div>
    </div>
  )
}
