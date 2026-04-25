import "server-only"
import { createClient } from "@/lib/supabase/server"
import { DEFAULT_EVENT_TYPE_OPTIONS, type EventTypeOption } from "./timeline-event-types"

/**
 * Fetch event types from database - SERVER ONLY
 * Must be called from Server Components or Server Actions only
 */
export async function getTimelineEventTypes(): Promise<EventTypeOption[]> {
  try {
    const supabase = await createClient()
    const primary = await supabase
      .from("timeline_event_types")
      .select("slug, label, color")
      .order("sort_order", { ascending: true })

    if (!primary.error && primary.data && primary.data.length > 0) {
      return primary.data.map((row) => ({
        value: row.slug,
        label: row.label,
        color: row.color,
      }))
    }

    const fallback = await supabase
      .from("timeline_event_types")
      .select("value, label, bg_color, display_order")
      .order("display_order", { ascending: true })

    if (!fallback.error && fallback.data && fallback.data.length > 0) {
      return fallback.data.map((row) => ({
        value: row.value,
        label: row.label,
        color: row.bg_color,
      }))
    }

    return [...DEFAULT_EVENT_TYPE_OPTIONS]
  } catch {
    return [...DEFAULT_EVENT_TYPE_OPTIONS]
  }
}
