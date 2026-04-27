import "server-only"
import { createClient } from "@/lib/supabase/server"
import { DEFAULT_EVENT_TYPE_OPTIONS, type EventTypeOption } from "./timeline-event-types"
import { fetchTimelineEventTypesWithDeps } from "./timeline-event-types/site-scoped-fetch.mjs"

/**
 * Fetch event types from database for a single memorial site - SERVER ONLY.
 * Must be called from Server Components or Server Actions only. The caller is
 * responsible for resolving the site (e.g. via `resolveCurrentSite()`); we
 * never query without a site filter, so admin sessions and RLS-permissive
 * visitors cannot pool rows from multiple sites.
 */
export async function getTimelineEventTypes(siteId: string): Promise<EventTypeOption[]> {
  const id = typeof siteId === "string" ? siteId.trim() : ""
  if (!id) {
    throw new Error("getTimelineEventTypes(siteId): siteId is required")
  }

  try {
    const supabase = await createClient()
    const rows = await fetchTimelineEventTypesWithDeps({ supabase, siteId: id })
    if (rows.length > 0) return rows
    return [...DEFAULT_EVENT_TYPE_OPTIONS]
  } catch {
    return [...DEFAULT_EVENT_TYPE_OPTIONS]
  }
}
