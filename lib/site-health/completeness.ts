import "server-only"
import type { SupabaseClient } from "@supabase/supabase-js"

export interface SiteCompletenessStep {
  label: string
  done: boolean
  weight: number
}

export interface SiteCompleteness {
  score: number
  steps: SiteCompletenessStep[]
}

export async function computeSiteCompleteness(
  siteId: string,
  supabase: SupabaseClient,
): Promise<SiteCompleteness> {
  const [siteResult, aboutResult, heroResult, mediaResult, timelineResult, messagesResult] = await Promise.all([
    supabase.from("sites").select("theme, published_at").eq("id", siteId).single(),
    supabase.from("site_settings").select("value").eq("site_id", siteId).eq("key", "about_summary").maybeSingle(),
    supabase.from("site_settings").select("value").eq("site_id", siteId).eq("key", "hero_image_url").maybeSingle(),
    supabase.from("media").select("id", { count: "exact", head: true }).eq("site_id", siteId),
    supabase.from("timeline_events").select("id, event_type, title", { count: "exact" }).eq("site_id", siteId),
    supabase.from("messages").select("id, title", { count: "exact" }).eq("site_id", siteId),
  ])

  const site = siteResult.data
  const aboutValue = aboutResult.data?.value as string | null
  const heroImageUrl = heroResult.data?.value as string | null
  const mediaCount = mediaResult.count ?? 0

  const timelineEvents = timelineResult.data ?? []
  const seededTitles = new Set(["Life moments and memories"])
  const userAddedTimeline = timelineEvents.filter(
    (e) => !["birth", "death"].includes(e.event_type) && !seededTitles.has(e.title)
  ).length

  const allMessages = messagesResult.data ?? []
  const userAddedMessages = allMessages.filter(
    (m) => !String(m.title ?? "").startsWith("Welcome to ")
  ).length

  const aboutHasCustomContent = Boolean(
    aboutValue && !aboutValue.startsWith("A place to share memories")
  )

  const steps: SiteCompletenessStep[] = [
    { label: "Memorial photo uploaded", done: Boolean(heroImageUrl), weight: 20 },
    { label: "About text written", done: aboutHasCustomContent, weight: 15 },
    { label: "At least 1 gallery photo", done: mediaCount > 0, weight: 20 },
    { label: "At least 1 user-added timeline event", done: userAddedTimeline > 0, weight: 15 },
    { label: "At least 1 message/tribute", done: userAddedMessages > 0, weight: 10 },
    { label: "Color palette customized", done: site?.theme != null, weight: 5 },
    { label: "Site published", done: site?.published_at != null, weight: 15 },
  ]

  const score = steps.reduce((sum, s) => sum + (s.done ? s.weight : 0), 0)
  return { score, steps }
}
