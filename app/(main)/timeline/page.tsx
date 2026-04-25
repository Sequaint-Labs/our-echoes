import { createClient } from "@/lib/supabase/server"
import { TimelineView } from "@/components/timeline/timeline-view"
import { withLinkedMedia } from "@/lib/timeline-linked-media"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"

export const metadata = {
  title: "Life Timeline | Peter Nelson Memorial",
  description: "Journey through the key moments in the life of Peter Norman Tudhope Nelson",
}

async function getTimelineEvents(siteId: string | null) {
  const supabase = await createClient()
  let query = supabase
    .from("timeline_events")
    .select("*")
    .order("event_date", { ascending: true })
  if (siteId) {
    query = query.eq("site_id", siteId)
  }
  const { data: events } = await query

  return withLinkedMedia(supabase, events || [])
}

type TimelinePageProps = {
  searchParams?: Record<string, string | string[] | undefined>
}

export default async function TimelinePage({ searchParams }: TimelinePageProps) {
  const siteContext = await resolveCurrentSite(searchParams)
  const events = await getTimelineEvents(siteContext.site?.id ?? null)

  return (
    <div className="py-8 md:py-12">
      <div className="container mx-auto px-4">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-3xl md:text-4xl font-semibold text-primary mb-2">
            A Life Well Lived
          </h1>
          <p className="text-muted-foreground max-w-2xl mx-auto">
            Journey through the key moments and milestones that shaped Peter&apos;s remarkable life
          </p>
        </div>
        
        {/* Timeline */}
        <TimelineView events={events} />
      </div>
    </div>
  )
}
