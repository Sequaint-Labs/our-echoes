/**
 * Default event types - used as fallback when database is unavailable
 */
export const DEFAULT_EVENT_TYPE_OPTIONS = [
  { value: "birth", label: "Birth", color: "#e0f2fe" },
  { value: "death", label: "Death", color: "#e7e5e4" },
  { value: "marriage", label: "Marriage", color: "#ffe4e6" },
  { value: "child_birth", label: "Child's birth", color: "#ede9fe" },
  { value: "grandchild_birth", label: "Grandchild's birth", color: "#fae8ff" },
  { value: "milestone", label: "Milestone", color: "#fef3c7" },
  { value: "education", label: "Education", color: "#e0e7ff" },
  { value: "career", label: "Career", color: "#e2e8f0" },
  { value: "retirement", label: "Retirement", color: "#d1fae5" },
  { value: "travel", label: "Travel & moves", color: "#cffafe" },
  { value: "faith", label: "Faith & community", color: "#fefce8" },
  { value: "other", label: "Other", color: "#f5f5f4" },
] as const

export interface EventTypeOption {
  value: string
  label: string
  color: string
}

export type TimelineEventTypeId = string

// For backwards compatibility - sync version using defaults
export const TIMELINE_EVENT_TYPE_OPTIONS = DEFAULT_EVENT_TYPE_OPTIONS

const DEFAULT_LABEL_BY_VALUE = Object.fromEntries(
  DEFAULT_EVENT_TYPE_OPTIONS.map((o) => [o.value, o.label]),
) as Record<string, string>

const DEFAULT_COLOR_BY_VALUE = Object.fromEntries(
  DEFAULT_EVENT_TYPE_OPTIONS.map((o) => [o.value, o.color]),
) as Record<string, string>

export function timelineEventTypeLabel(
  raw: string | null | undefined,
  eventTypes?: EventTypeOption[]
): string {
  if (!raw || typeof raw !== "string") return DEFAULT_LABEL_BY_VALUE.milestone || "Milestone"
  const key = raw.trim()
  
  // Check dynamic types first
  if (eventTypes) {
    const found = eventTypes.find((t) => t.value === key)
    if (found) return found.label
  }
  
  // Fallback to defaults
  if (key in DEFAULT_LABEL_BY_VALUE) return DEFAULT_LABEL_BY_VALUE[key]
  return raw.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
}

export function timelineEventBadgeColor(
  raw: string | null | undefined,
  eventTypes?: EventTypeOption[]
): string {
  const type = raw?.trim() ?? "milestone"
  
  // Check dynamic types first
  if (eventTypes) {
    const found = eventTypes.find((t) => t.value === type)
    if (found) return found.color
  }
  
  // Fallback to defaults
  return DEFAULT_COLOR_BY_VALUE[type] || "#f5f5f4"
}

// Helper to generate contrasting text color
function getContrastingTextColor(bgColor: string): string {
  // Convert hex to RGB
  const hex = bgColor.replace("#", "")
  const r = parseInt(hex.substr(0, 2), 16)
  const g = parseInt(hex.substr(2, 2), 16)
  const b = parseInt(hex.substr(4, 2), 16)
  
  // Calculate luminance
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  
  // Return dark text for light backgrounds, light text for dark backgrounds
  return luminance > 0.5 ? "#1f2937" : "#ffffff"
}

export function timelineEventBadgeStyle(
  raw: string | null | undefined,
  eventTypes?: EventTypeOption[]
): React.CSSProperties {
  const color = timelineEventBadgeColor(raw, eventTypes)
  const textColor = getContrastingTextColor(color)
  
  return {
    backgroundColor: color,
    color: textColor,
    borderColor: color,
  }
}

// Legacy function for backwards compatibility
export function timelineEventBadgeClass(raw: string | null | undefined): string {
  const type = raw?.trim() ?? "milestone"
  switch (type) {
    case "birth":
      return "bg-sky-100 text-sky-900 border border-sky-200/80"
    case "death":
      return "bg-stone-200 text-stone-800 border border-stone-300/80"
    case "marriage":
      return "bg-rose-100 text-rose-900 border border-rose-200/80"
    case "child_birth":
      return "bg-violet-100 text-violet-900 border border-violet-200/80"
    case "grandchild_birth":
      return "bg-fuchsia-100 text-fuchsia-900 border border-fuchsia-200/80"
    case "milestone":
      return "bg-amber-100 text-amber-950 border border-amber-200/80"
    case "education":
      return "bg-indigo-100 text-indigo-900 border border-indigo-200/80"
    case "career":
      return "bg-slate-200 text-slate-900 border border-slate-300/80"
    case "retirement":
      return "bg-emerald-100 text-emerald-900 border border-emerald-200/80"
    case "travel":
      return "bg-cyan-100 text-cyan-900 border border-cyan-200/80"
    case "faith":
      return "bg-amber-50 text-amber-950 border border-amber-200/70"
    case "other":
      return "bg-muted text-muted-foreground border border-border"
    default:
      return "bg-muted text-muted-foreground border border-border"
  }
}
