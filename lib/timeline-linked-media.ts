import type { SupabaseClient } from "@supabase/supabase-js"

export type LinkedMediaSummary = {
  id: string
  file_url: string
  media_type: "photo" | "video"
  title: string
}

export async function withLinkedMedia<
  T extends { linked_media_id?: string | null },
>(supabase: SupabaseClient, events: T[]): Promise<(T & { linked_media: LinkedMediaSummary | null })[]> {
  const mediaIds = [
    ...new Set(
      events
        .map((e) => e.linked_media_id)
        .filter((id): id is string => typeof id === "string" && id.length > 0),
    ),
  ]

  if (mediaIds.length === 0) {
    return events.map((e) => ({ ...e, linked_media: null }))
  }

  const { data: mediaRows } = await supabase
    .from("media")
    .select("id, file_url, media_type, title")
    .in("id", mediaIds)

  const byId = new Map(
    (mediaRows || []).map((m) => [
      m.id,
      {
        id: m.id,
        file_url: m.file_url,
        media_type: m.media_type as "photo" | "video",
        title: m.title ?? "",
      },
    ]),
  )

  return events.map((e) => ({
    ...e,
    linked_media: e.linked_media_id ? byId.get(e.linked_media_id) ?? null : null,
  }))
}
