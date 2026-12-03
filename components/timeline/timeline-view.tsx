"use client"

import Image from "next/image"
import Link from "next/link"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { timelineEventBadgeClass, timelineEventTypeLabel } from "@/lib/timeline-event-types"

interface LinkedMediaRef {
  id: string
  file_url: string
  media_type: "photo" | "video"
  title: string
}

interface TimelineEvent {
  id: string
  title: string
  description: string | null
  event_date: string
  image_url: string | null
  event_type?: string | null
  linked_media?: LinkedMediaRef | null
}

interface TimelineViewProps {
  events: TimelineEvent[]
}

// Mobile layout geometry (all relative to container left edge, container has px-4 = 16px padding):
// - Dot column: w-10 = 40px wide, dot (w-6 = 24px) centered → dot center at 20px from col left
// - From viewport: 16px padding + 20px = 36px. Line left edge = 36px - 1px (half of 2px line) = 35px from viewport = 19px from container
// - Dot top: pt-4 = 16px padding + h-6/2 = 12px → dot center at 28px from row top
// - Connector: must start at right edge of dot (16px + 8px col padding + 24px dot = col right edge at 40px) and be at mt-[28px]
const DOT_COL_W = "w-10"         // 40px column
const LINE_LEFT  = "left-[19px]" // vertically lines up with dot center

export function TimelineView({ events }: TimelineViewProps) {
  if (!events || events.length === 0) {
    return (
      <Card className="max-w-md mx-auto border-gold/20">
        <CardContent className="p-8 text-center">
          <p className="text-muted-foreground text-lg">Timeline events are being prepared.</p>
          <p className="text-sm text-muted-foreground/70 mt-2">
            Check back soon to explore the life journey.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="relative max-w-4xl mx-auto px-4 md:px-0">

      {/* Single continuous vertical line for full height - mobile left, desktop center */}
      <div className={cn(
        "absolute top-0 bottom-0 w-0.5 bg-gold/30",
        LINE_LEFT,
        "md:left-1/2 md:-translate-x-px",
      )} />

      <div className="space-y-8 md:space-y-4">
        {events.map((event, index) => {
          const isLeft = index % 2 === 0
          const eventDate = new Date(event.event_date)
          const year = eventDate.getFullYear()
          const typeId = event.event_type?.trim() || "milestone"
          const badgeLabel = timelineEventTypeLabel(typeId)
          const linked = event.linked_media
          const displayUrl = linked?.file_url ?? event.image_url ?? null
          const showVideo = linked?.media_type === "video" && Boolean(displayUrl)
          const mediaAlt = linked?.title || event.title

          const mediaBlock = displayUrl ? (
            <div className="mb-4">
              {linked ? (
                <Link href={`/gallery?item=${linked.id}`} className="block overflow-hidden rounded-lg bg-muted transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:hover:scale-[1.015]">
                  {showVideo
                    ? <video src={displayUrl} className="w-full max-h-80 object-contain" preload="metadata" />
                    : <img src={displayUrl} alt={mediaAlt} className="w-full max-h-80 object-contain" />}
                </Link>
              ) : (
                <div className="overflow-hidden rounded-lg bg-muted">
                  {showVideo
                    ? <video src={displayUrl} controls className="w-full max-h-80 object-contain" preload="metadata" />
                    : <img src={displayUrl} alt={mediaAlt} className="w-full max-h-80 object-contain" />}
                </div>
              )}
            </div>
          ) : null

          return (
            <div key={event.id} className="relative">

              {/* ── MOBILE layout ── */}
              <div className="flex items-start md:hidden">

                {/* Dot column - w-10 (40px), dot (w-6) centered = dot center at 20px from col left */}
                <div className={cn("relative shrink-0 flex justify-center pt-4 -translate-x-4 md:translate-x-0", DOT_COL_W)}>
                  <div className="z-10 flex h-6 w-6 items-center justify-center rounded-full border-4 border-gold bg-background">
                    <div className="h-2 w-2 rounded-full bg-gold" />
                  </div>
                </div>

                {/* Card — pl-4 gives space after the absolute connector */}
                <div className="flex-1 py-2 relative">
                  {/* Horizontal connector: top-[28px] = dot center (pt-4=16px + h-6/2=12px), spans from col right to card left edge */}
                  <div className="absolute left-0 top-[28px] h-0.5 w-6 bg-gold/30 -translate-x-full" />
                  <Card className="border-gold/20 transition-[border-color,box-shadow] duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-gold/40 hover:shadow-[var(--oe-shadow-lift)]">
                    <CardContent className="p-4">
                      <div className="mb-3 flex items-start justify-between gap-3">
                        <span className={cn(
                          "inline-flex max-w-[min(100%,14rem)] items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
                          timelineEventBadgeClass(typeId),
                        )}>
                          {badgeLabel}
                        </span>
                        <span className="shrink-0 text-sm font-semibold tabular-nums text-gold">{year}</span>
                      </div>
                      {mediaBlock}
                      <h3 className="mb-2 text-lg font-semibold text-primary">{event.title}</h3>
                      {event.description && <p className="text-sm text-muted-foreground">{event.description}</p>}
                      <p className="mt-3 text-xs text-muted-foreground/70">
                        {eventDate.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
                      </p>
                    </CardContent>
                  </Card>
                </div>
              </div>

              {/* ── DESKTOP layout: alternating left/right cards ── */}
              <div className={cn(
                "hidden md:flex md:items-start",
                isLeft ? "md:flex-row-reverse" : "md:flex-row",
              )}>
                {/* Dot on center line */}
                <div
                  className="absolute z-10 flex h-6 w-6 items-center justify-center rounded-full border-4 border-gold bg-background left-1/2 top-6 -translate-x-1/2"
                  aria-hidden
                >
                  <div className="h-2 w-2 rounded-full bg-gold" />
                </div>

                {/* Horizontal connector line */}
                <div
                  className={cn(
                    "absolute h-0.5 bg-gold/30 top-[35px]",
                    isLeft
                      ? "right-[calc(50%+12px)] left-auto w-[4rem]"
                      : "left-[calc(50%+12px)] w-[4rem]",
                  )}
                  aria-hidden
                />

                {/* Spacer pushes card away from center */}
                <div className="w-[calc(50%+4rem)]" />

                {/* Card */}
                <Card className="relative border-gold/20 transition-[border-color,box-shadow] duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-gold/40 hover:shadow-[var(--oe-shadow-lift)] w-[calc(50%-5rem)]">
                  <CardContent className="p-6">
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <span className={cn(
                        "inline-flex max-w-[min(100%,14rem)] items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
                        timelineEventBadgeClass(typeId),
                      )}>
                        {badgeLabel}
                      </span>
                      <span className="shrink-0 text-sm font-semibold tabular-nums text-gold">{year}</span>
                    </div>
                    {mediaBlock}
                    <h3 className="mb-2 text-lg font-semibold text-primary md:text-xl">{event.title}</h3>
                    {event.description && <p className="text-sm text-muted-foreground">{event.description}</p>}
                    <p className="mt-3 text-xs text-muted-foreground/70">
                      {eventDate.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
                    </p>
                  </CardContent>
                </Card>
              </div>

            </div>
          )
        })}
      </div>

      {/* End dot */}
      <div className="relative mt-4 flex items-center md:justify-center">
        {/* Mobile: end dot centered in the dot column (w-10 = 40px, dot center at 20px) */}
        <div className={cn("shrink-0 flex justify-center -translate-x-4 md:translate-x-0", DOT_COL_W)}>
          <div className="h-4 w-4 rounded-full bg-gold md:hidden" />
        </div>
        <div className="hidden md:block absolute left-1/2 -translate-x-1/2 h-4 w-4 rounded-full bg-gold" />
      </div>
    </div>
  )
}
