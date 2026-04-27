"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Plus, Pencil, Trash2, GripVertical } from "lucide-react"
import { toast } from "sonner"
import { formatClientError } from "@/lib/format-client-error"

interface EventType {
  id: string
  value: string
  label: string
  color: string
  display_order: number
}

const sortEventTypesByLabel = (items: EventType[]) =>
  [...items].sort((a, b) => a.label.localeCompare(b.label))

type ClientErrorMeta = {
  name?: string
  code?: string
  details?: string
  hint?: string
  status?: number
  statusText?: string
  stack?: string
  raw?: string
  ownProps?: Record<string, unknown>
}

const LEGACY_BG_TOKEN_TO_HEX: Record<string, string> = {
  "bg-sky-100": "#e0f2fe",
  "bg-stone-200": "#e7e5e4",
  "bg-rose-100": "#ffe4e6",
  "bg-violet-100": "#ede9fe",
  "bg-fuchsia-100": "#fae8ff",
  "bg-amber-100": "#fef3c7",
  "bg-indigo-100": "#e0e7ff",
  "bg-slate-200": "#e2e8f0",
  "bg-emerald-100": "#d1fae5",
  "bg-cyan-100": "#cffafe",
  "bg-amber-50": "#fefce8",
  "bg-muted": "#f5f5f4",
}

function normalizeEditorColor(raw: string | null | undefined): string {
  const value = (raw || "").trim().toLowerCase()
  if (/^#[0-9a-f]{6}$/i.test(value)) return value
  if (/^#[0-9a-f]{3}$/i.test(value)) {
    const compact = value.slice(1)
    return `#${compact[0]}${compact[0]}${compact[1]}${compact[1]}${compact[2]}${compact[2]}`
  }
  if (value in LEGACY_BG_TOKEN_TO_HEX) return LEGACY_BG_TOKEN_TO_HEX[value]
  return "#e0f2fe"
}

function getClientErrorMeta(error: unknown): ClientErrorMeta {
  if (!error || typeof error !== "object") {
    return { raw: String(error) }
  }

  const candidate = error as Record<string, unknown>
  const ownProps = Object.getOwnPropertyNames(candidate).reduce<Record<string, unknown>>((acc, key) => {
    acc[key] = candidate[key]
    return acc
  }, {})

  const raw =
    typeof candidate.toString === "function"
      ? String(candidate.toString())
      : undefined

  return {
    name: typeof candidate.name === "string" ? candidate.name : undefined,
    code: typeof candidate.code === "string" ? candidate.code : undefined,
    details: typeof candidate.details === "string" ? candidate.details : undefined,
    hint: typeof candidate.hint === "string" ? candidate.hint : undefined,
    status: typeof candidate.status === "number" ? candidate.status : undefined,
    statusText: typeof candidate.statusText === "string" ? candidate.statusText : undefined,
    stack: typeof candidate.stack === "string" ? candidate.stack : undefined,
    raw,
    ownProps,
  }
}

interface TimelineEventTypesEditorProps {
  siteId: string
  onEventTypesChanged?: () => void | Promise<void>
}

export function TimelineEventTypesEditor({ siteId, onEventTypesChanged }: TimelineEventTypesEditorProps) {
  const [eventTypes, setEventTypes] = useState<EventType[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingType, setEditingType] = useState<EventType | null>(null)
  const [formData, setFormData] = useState({ slug: "", label: "", color: "#e0f2fe" })
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [typeToDelete, setTypeToDelete] = useState<EventType | null>(null)
  const [schemaMode, setSchemaMode] = useState<"legacy" | "new">("legacy")
  
  const supabase = createClient()

  const fetchEventTypes = async () => {
    setLoading(true)
    const primary = await supabase
      .from("timeline_event_types")
      .select("id, slug, label, color, sort_order")
      .eq("site_id", siteId)
      .order("sort_order", { ascending: true })

    if (!primary.error && primary.data) {
      setSchemaMode("new")
      setEventTypes(
        sortEventTypesByLabel(
          primary.data.map((row) => ({
          id: row.id,
          value: row.slug,
          label: row.label,
          color: normalizeEditorColor(row.color),
          display_order: row.sort_order,
          }))
        )
      )
      setLoading(false)
      return
    }

    const fallback = await supabase
      .from("timeline_event_types")
      .select("id, value, label, bg_color, display_order")
      .eq("site_id", siteId)
      .order("display_order", { ascending: true })

    if (fallback.error) {
      const message = formatClientError(fallback.error)
      const meta = getClientErrorMeta(fallback.error)
      const toastMessage =
        message !== "Something went wrong"
          ? message
          : meta.details || meta.hint || meta.raw || "Failed to load event types"
      toast.error(toastMessage)
      console.error("Failed to load event types", { message, ...meta, error: fallback.error })
    } else {
      setSchemaMode("legacy")
      setEventTypes(
        sortEventTypesByLabel(
          (fallback.data || []).map((row) => ({
          id: row.id,
          value: row.value,
          label: row.label,
          color: normalizeEditorColor(row.bg_color),
          display_order: row.display_order,
          }))
        )
      )
    }
    setLoading(false)
  }

  useEffect(() => {
    fetchEventTypes()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteId])

  const openCreateDialog = () => {
    setEditingType(null)
    setFormData({ slug: "", label: "", color: "#e0f2fe" })
    setDialogOpen(true)
  }

  const openEditDialog = (eventType: EventType) => {
    setEditingType(eventType)
    setFormData({
      slug: eventType.value,
      label: eventType.label,
      color: normalizeEditorColor(eventType.color),
    })
    setDialogOpen(true)
  }

  const handleSave = async () => {
    if (!formData.slug.trim() || !formData.label.trim()) {
      toast.error("Slug and label are required")
      return
    }

    // Validate slug format
    const slugRegex = /^[a-z0-9_]+$/
    if (!slugRegex.test(formData.slug)) {
      toast.error("Slug must contain only lowercase letters, numbers, and underscores")
      return
    }

    if (editingType) {
      // Update existing
      const updatePayload =
        schemaMode === "new"
          ? {
              slug: formData.slug,
              label: formData.label,
              color: formData.color,
            }
          : {
              value: formData.slug,
              label: formData.label,
              bg_color: formData.color,
            }
      const { error } = await supabase
        .from("timeline_event_types")
        .update(updatePayload)
        .eq("id", editingType.id)
        .eq("site_id", siteId)

      if (error) {
        const message = formatClientError(error)
        toast.error(message)
        console.error("Failed to update event type", { message, ...getClientErrorMeta(error), error })
        return
      }
      toast.success("Event type updated")
    } else {
      // Create new
      const maxOrder = eventTypes.length > 0 
        ? Math.max(...eventTypes.map((t) => t.display_order))
        : 0

      const insertPayload =
        schemaMode === "new"
          ? {
              slug: formData.slug,
              label: formData.label,
              color: formData.color,
              sort_order: maxOrder + 1,
            }
          : {
              value: formData.slug,
              label: formData.label,
              bg_color: formData.color,
              text_color: "#1f2937",
              border_color: formData.color,
              display_order: maxOrder + 1,
            }

      const { error } = await supabase
        .from("timeline_event_types")
        .insert({ ...insertPayload, site_id: siteId })

      if (error) {
        if (error.code === "23505") {
          toast.error("An event type with this slug already exists")
        } else {
          toast.error(formatClientError(error))
        }
        console.error("Failed to create event type", {
          message: formatClientError(error),
          ...getClientErrorMeta(error),
          error,
        })
        return
      }
      toast.success("Event type created")
    }

    setDialogOpen(false)
    await fetchEventTypes()
    await onEventTypesChanged?.()
  }

  const openDeleteDialog = (eventType: EventType) => {
    setTypeToDelete(eventType)
    setDeleteDialogOpen(true)
  }

  const handleDelete = async () => {
    if (!typeToDelete) return

    const { error } = await supabase
      .from("timeline_event_types")
      .delete()
      .eq("id", typeToDelete.id)
      .eq("site_id", siteId)

    if (error) {
      const message = formatClientError(error)
      toast.error(message)
      console.error("Failed to delete event type", { message, ...getClientErrorMeta(error), error })
      return
    }

    toast.success("Event type deleted")
    setDeleteDialogOpen(false)
    setTypeToDelete(null)
    await fetchEventTypes()
    await onEventTypesChanged?.()
  }

  // Helper to get contrasting text color
  const getContrastingTextColor = (bgColor: string): string => {
    const hex = bgColor.replace("#", "")
    const r = parseInt(hex.substr(0, 2), 16)
    const g = parseInt(hex.substr(2, 2), 16)
    const b = parseInt(hex.substr(4, 2), 16)
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
    return luminance > 0.5 ? "#1f2937" : "#ffffff"
  }

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Event Types</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-sm">Loading...</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
          <div>
            <CardTitle className="text-lg">Event Types</CardTitle>
            <CardDescription>Customize timeline milestone types and colors</CardDescription>
          </div>
          <Button size="sm" onClick={openCreateDialog}>
            <Plus className="h-4 w-4 mr-1" />
            Add Type
          </Button>
        </CardHeader>
        <CardContent>
          {eventTypes.length === 0 ? (
            <p className="text-muted-foreground text-sm text-center py-4">
              No event types defined. Click &quot;Add Type&quot; to create one.
            </p>
          ) : (
            <div className="space-y-2">
              {eventTypes.map((eventType) => (
                <div
                  key={eventType.id}
                  className="flex items-center gap-3 p-2 rounded-lg border bg-card hover:bg-muted/50 transition-colors"
                >
                  <GripVertical className="h-4 w-4 text-muted-foreground cursor-grab" />
                  <span
                    className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border"
                    style={{
                      backgroundColor: eventType.color,
                      color: getContrastingTextColor(eventType.color),
                      borderColor: eventType.color,
                    }}
                  >
                    {eventType.label}
                  </span>
                  <span className="text-xs text-muted-foreground font-mono flex-1">
                    {eventType.value}
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => openEditDialog(eventType)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span className="sr-only">Edit</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={() => openDeleteDialog(eventType)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span className="sr-only">Delete</span>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingType ? "Edit Event Type" : "Create Event Type"}
            </DialogTitle>
            <DialogDescription>
              {editingType
                ? "Update the event type details below."
                : "Add a new milestone type for timeline events."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="slug">Slug</Label>
              <Input
                id="slug"
                placeholder="e.g., graduation"
                value={formData.slug}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    slug: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_"),
                  }))
                }
                disabled={!!editingType}
              />
              <p className="text-xs text-muted-foreground">
                Unique identifier (lowercase, no spaces)
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="label">Label</Label>
              <Input
                id="label"
                placeholder="e.g., Graduation"
                value={formData.label}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, label: e.target.value }))
                }
              />
              <p className="text-xs text-muted-foreground">
                Display name shown on the timeline
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="color">Badge Color</Label>
              <div className="flex items-center gap-3">
                <div className="relative">
                  <input
                    type="color"
                    id="color"
                    value={formData.color}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, color: e.target.value }))
                    }
                    className="w-12 h-10 rounded border cursor-pointer"
                  />
                </div>
                <Input
                  value={formData.color}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, color: e.target.value }))
                  }
                  placeholder="#e0f2fe"
                  className="flex-1 font-mono"
                />
                <span
                  className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border whitespace-nowrap"
                  style={{
                    backgroundColor: formData.color,
                    color: getContrastingTextColor(formData.color),
                    borderColor: formData.color,
                  }}
                >
                  {formData.label || "Preview"}
                </span>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave}>
              {editingType ? "Save Changes" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Event Type</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete the &quot;{typeToDelete?.label}&quot; event type?
              This will not affect existing timeline events.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
