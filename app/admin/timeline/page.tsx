"use client"

import { useState, useEffect, useCallback } from "react"
import { createClient } from "@/lib/supabase/client"
import { withLinkedMedia } from "@/lib/timeline-linked-media"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Plus, Pencil, Trash2, GripVertical } from "lucide-react"
import { cn } from "@/lib/utils"
import { format } from "date-fns"
import { toast } from "sonner"
import {
  TIMELINE_EVENT_TYPE_OPTIONS,
  timelineEventBadgeClass,
  timelineEventTypeLabel,
  type EventTypeOption,
} from "@/lib/timeline-event-types"
import { TimelineEventTypesEditor } from "@/components/admin/timeline-event-types-editor"

type PickableMedia = {
  id: string
  title: string
  file_url: string
  media_type: "photo" | "video"
}

type TimelineEvent = {
  id: string
  event_date: string
  title: string
  description: string | null
  image_url: string | null
  event_type?: string | null
  linked_media_id?: string | null
  display_order: number
  created_at: string
  linked_media?: { id: string; file_url: string; media_type: string } | null
}

const sortEventTypeOptionsByLabel = (items: EventTypeOption[]) =>
  [...items].sort((a, b) => a.label.localeCompare(b.label))

export default function TimelineEditorPage() {
  const [events, setEvents] = useState<TimelineEvent[]>([])
  const [pickableMedia, setPickableMedia] = useState<PickableMedia[]>([])
  const [eventTypes, setEventTypes] = useState<EventTypeOption[]>([...TIMELINE_EVENT_TYPE_OPTIONS])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingEvent, setEditingEvent] = useState<TimelineEvent | null>(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [eventToDelete, setEventToDelete] = useState<TimelineEvent | null>(null)

  const [formData, setFormData] = useState({
    event_date: "",
    event_type: "milestone",
    title: "",
    description: "",
    image_url: "",
    linked_media_id: "",
  })

  const supabase = createClient()

  const fetchPickableMedia = useCallback(async () => {
    const { data, error } = await supabase
      .from("media")
      .select("id, title, file_url, media_type")
      .eq("status", "approved")
      .eq("visibility", "public")
      .order("created_at", { ascending: false })

    if (error) {
      console.error("Error fetching gallery media:", error)
      setPickableMedia([])
      return
    }
    setPickableMedia((data || []) as PickableMedia[])
  }, [supabase])

  const fetchEvents = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from("timeline_events")
      .select("*")
      .order("event_date", { ascending: true })

    if (error) {
      console.error("Error fetching events:", error)
      setEvents([])
    } else {
      setEvents(await withLinkedMedia(supabase, data || []))
    }
    setLoading(false)
  }, [supabase])

  const fetchEventTypes = useCallback(async () => {
    const primary = await supabase
      .from("timeline_event_types")
      .select("slug, label, color")
      .order("sort_order", { ascending: true })

    if (!primary.error && primary.data && primary.data.length > 0) {
      setEventTypes(
        sortEventTypeOptionsByLabel(
          primary.data.map((row) => ({
            value: row.slug,
            label: row.label,
            color: row.color,
          }))
        )
      )
      return
    }

    const fallback = await supabase
      .from("timeline_event_types")
      .select("value, label, bg_color, display_order")
      .order("display_order", { ascending: true })

    if (!fallback.error && fallback.data && fallback.data.length > 0) {
      setEventTypes(
        sortEventTypeOptionsByLabel(
          fallback.data.map((row) => ({
            value: row.value,
            label: row.label,
            color: row.bg_color,
          }))
        )
      )
    }
  }, [supabase])

  useEffect(() => {
    fetchEvents()
    fetchEventTypes()
  }, [fetchEvents, fetchEventTypes])

  useEffect(() => {
    fetchPickableMedia()
  }, [fetchPickableMedia])

  const openCreateDialog = () => {
    void fetchEventTypes()
    setEditingEvent(null)
    setFormData({
      event_date: "",
      event_type: "milestone",
      title: "",
      description: "",
      image_url: "",
      linked_media_id: "",
    })
    setDialogOpen(true)
  }

  const openEditDialog = (event: TimelineEvent) => {
    void fetchEventTypes()
    setEditingEvent(event)
    setFormData({
      event_date: event.event_date,
      event_type: event.event_type?.trim() || "milestone",
      title: event.title,
      description: event.description || "",
      image_url: event.image_url || "",
      linked_media_id: event.linked_media_id || "",
    })
    setDialogOpen(true)
  }

  /** Only include `linked_media_id` when needed — PostgREST errors if the column is absent (migration not applied). */
  function buildTimelinePayload(): Record<string, unknown> {
    const linkedId = formData.linked_media_id.trim()
    const payload: Record<string, unknown> = {
      event_date: formData.event_date,
      event_type: formData.event_type,
      title: formData.title,
      description: formData.description || null,
      image_url: formData.image_url.trim() || null,
      display_order: editingEvent?.display_order ?? events.length,
    }
    if (linkedId) {
      payload.linked_media_id = linkedId
    } else if (editingEvent?.linked_media_id) {
      payload.linked_media_id = null
    }
    return payload
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const eventData = buildTimelinePayload()

    if (editingEvent) {
      const { error } = await supabase.from("timeline_events").update(eventData).eq("id", editingEvent.id)
      if (error) {
        toast.error(error.message)
        return
      }
      toast.success("Event updated")
    } else {
      const { error } = await supabase.from("timeline_events").insert(eventData)
      if (error) {
        toast.error(error.message)
        return
      }
      toast.success("Event added")
    }

    setDialogOpen(false)
    setEditingEvent(null)
    fetchEvents()
  }

  const confirmDelete = (event: TimelineEvent) => {
    setEventToDelete(event)
    setDeleteDialogOpen(true)
  }

  const handleDelete = async () => {
    if (!eventToDelete) return
    await supabase.from("timeline_events").delete().eq("id", eventToDelete.id)
    setDeleteDialogOpen(false)
    setEventToDelete(null)
    fetchEvents()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 pl-12 md:pl-0 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-serif text-3xl text-foreground">Timeline Editor</h1>
          <p className="text-muted-foreground mt-1">Manage life events on Peter&apos;s timeline</p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:items-end">
          <Button type="button" className="w-full shrink-0 sm:w-auto" onClick={openCreateDialog}>
            <Plus className="h-4 w-4 mr-2" />
            Add Event
          </Button>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editingEvent ? "Edit Event" : "Add New Event"}</DialogTitle>
                <DialogDescription>
                  {editingEvent ? "Update the timeline event details" : "Add a new milestone to Peter's life timeline"}
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="event_date">Date</Label>
                  <Input
                    id="event_date"
                    type="date"
                    value={formData.event_date}
                    onChange={(e) => setFormData({ ...formData, event_date: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="event_type">Milestone type</Label>
                  <p className="text-xs text-muted-foreground">
                    Shown as a badge on the public timeline.
                  </p>
                  <Select
                    value={formData.event_type}
                    onValueChange={(v) => setFormData({ ...formData, event_type: v })}
                  >
                    <SelectTrigger id="event_type" className="w-full">
                      <SelectValue placeholder="Select type" />
                    </SelectTrigger>
                    <SelectContent>
                      {eventTypes.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="title">Title</Label>
                  <Input
                    id="title"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder="e.g., Born in Johannesburg"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="description">Description (optional)</Label>
                  <Textarea
                    id="description"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Additional details about this event..."
                    rows={3}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Gallery media (optional)</Label>
                  <p className="text-xs text-muted-foreground">
                    Link an approved, public photo or video from the memorial gallery. When set, it is shown on the
                    timeline instead of the image URL below.
                  </p>
                  <Select
                    value={formData.linked_media_id || "__none__"}
                    onValueChange={(v) =>
                      setFormData({ ...formData, linked_media_id: v === "__none__" ? "" : v })
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="No gallery media" />
                    </SelectTrigger>
                    <SelectContent className="max-h-60">
                      <SelectItem value="__none__">None</SelectItem>
                      {pickableMedia.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.title} ({m.media_type})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="image_url">Image URL (optional)</Label>
                  <p className="text-xs text-muted-foreground">Used when no gallery media is linked.</p>
                  <Input
                    id="image_url"
                    type="url"
                    value={formData.image_url}
                    onChange={(e) => setFormData({ ...formData, image_url: e.target.value })}
                    placeholder="https://..."
                  />
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit">{editingEvent ? "Save Changes" : "Add Event"}</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Timeline Events</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="py-8 text-center text-muted-foreground">Loading events...</div>
          ) : events.length === 0 ? (
            <div className="py-8 text-center text-muted-foreground">
              <p>No timeline events yet.</p>
              <p className="text-sm mt-1">Click &quot;Add Event&quot; to create the first milestone.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {events.map((event) => {
                const hasMedia = event.linked_media?.file_url || event.image_url
                const isVideo = event.linked_media?.media_type === "video"
                
                return (
                  <div
                    key={event.id}
                    className="rounded-lg border p-4 hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex flex-col md:flex-row md:gap-4">
                      {/* Left side: Event details */}
                      <div className="flex items-start gap-3 flex-1 min-w-0">
                        <div className="cursor-grab text-muted-foreground mt-1">
                          <GripVertical className="h-5 w-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="mb-1 flex flex-wrap items-center gap-2">
                            <span
                              className={cn(
                                "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
                                timelineEventBadgeClass(event.event_type?.trim() || "milestone"),
                              )}
                            >
                              {timelineEventTypeLabel(event.event_type)}
                            </span>
                            <span className="text-sm font-medium text-accent">
                              {format(new Date(event.event_date), "MMMM d, yyyy")}
                            </span>
                          </div>
                          <h3 className="font-semibold">{event.title}</h3>
                          {event.description && (
                            <p className="text-sm text-muted-foreground line-clamp-2 mt-1">{event.description}</p>
                          )}
                          {/* Action buttons - visible on mobile below content */}
                          <div className="flex items-center gap-1 mt-2 md:hidden">
                            <Button variant="outline" size="sm" onClick={() => openEditDialog(event)}>
                              <Pencil className="h-4 w-4 mr-1" />
                              Edit
                            </Button>
                            <Button variant="outline" size="sm" className="text-red-600 hover:text-red-700 hover:bg-red-50" onClick={() => confirmDelete(event)}>
                              <Trash2 className="h-4 w-4 mr-1" />
                              Delete
                            </Button>
                          </div>
                        </div>
                      </div>
                      
                      {/* Right side: Photo and actions (desktop) */}
                      <div className="flex items-center gap-3 mt-3 md:mt-0">
                        {/* Linked photo - larger on desktop */}
                        {isVideo ? (
                          <div className="flex h-20 w-32 md:h-24 md:w-40 flex-shrink-0 items-center justify-center rounded-lg bg-muted text-sm text-muted-foreground">
                            Video linked
                          </div>
                        ) : hasMedia ? (
                          <div className="h-20 w-32 md:h-24 md:w-40 flex-shrink-0 overflow-hidden rounded-lg bg-muted">
                            <img
                              src={event.linked_media?.file_url || event.image_url || ""}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          </div>
                        ) : (
                          <div className="hidden md:flex h-24 w-40 flex-shrink-0 items-center justify-center rounded-lg bg-muted/50 border-2 border-dashed border-muted-foreground/20 text-xs text-muted-foreground">
                            No image
                          </div>
                        )}
                        
                        {/* Action buttons - desktop only */}
                        <div className="hidden md:flex flex-col gap-1">
                          <Button variant="ghost" size="sm" onClick={() => openEditDialog(event)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-700 hover:bg-red-50" onClick={() => confirmDelete(event)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Event Types Editor */}
      <TimelineEventTypesEditor onEventTypesChanged={fetchEventTypes} />

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Event</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete &quot;{eventToDelete?.title}&quot;? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
