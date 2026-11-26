"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import Link from "next/link"
import { ImageOff, Play } from "lucide-react"
import { cn } from "@/lib/utils"
import { DELETED_USER_DISPLAY_NAME } from "@/lib/users/display-name"

const LEGACY_BROKEN_URLS = new Set([
  "/peter-nelson-hero.png",
  "/memorial-hero-placeholder.svg",
])

function isUsableImageUrl(url: string | null | undefined): boolean {
  if (!url) return false
  const trimmed = url.trim()
  if (!trimmed) return false
  if (LEGACY_BROKEN_URLS.has(trimmed)) return false
  return true
}

const INITIAL_VISIBLE_CARDS = 4
const REVEAL_BATCH_SIZE = 1
const REVEAL_BATCH_INTERVAL_MS = 120
const CROSSFADE_DURATION_MS = 900

type MemoryFeedItem =
  | {
      kind: "media"
      id: string
      created_at: string
      authorName: string
      preview: string
      file_url: string
      thumbnail_url: string | null
      media_type: "photo" | "video"
      href: string
    }
  | {
      kind: "message"
      id: string
      created_at: string
      authorName: string
      title: string
      content: string
      href: string
    }

interface AnimatedMemoryGridProps {
  initialMemories: MemoryFeedItem[]
  allMemories: MemoryFeedItem[]
  flipMinSeconds?: number
  flipMaxSeconds?: number
}

function MemoryTileInner({
  item,
  priorityIndex,
  isBroken,
  onMarkBroken,
}: {
  item: MemoryFeedItem
  priorityIndex: number
  isBroken: boolean
  onMarkBroken: (id: string) => void
}) {
  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-lg bg-card">
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-t-md bg-muted/50">
        {item.kind === "media" && item.media_type === "photo" && (() => {
          const previewSrc = item.thumbnail_url || item.file_url
          const broken = !isUsableImageUrl(previewSrc) || isBroken
          if (broken) {
            return (
              <div
                className="flex h-full flex-col items-center justify-center gap-1.5 bg-secondary/50 p-3 text-muted-foreground"
                role="img"
                aria-label="No photo uploaded yet"
              >
                <ImageOff className="h-7 w-7 opacity-60" aria-hidden />
                <span className="text-[10px] font-medium uppercase tracking-wider">No photo</span>
              </div>
            )
          }
          return (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewSrc}
              alt={item.preview}
              loading={priorityIndex < 2 ? "eager" : "lazy"}
              decoding="async"
              fetchPriority={priorityIndex === 0 ? "high" : "auto"}
              onError={() => onMarkBroken(item.id)}
              className="object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:scale-[1.02]"
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
            />
          )
        })()}
        {item.kind === "media" && item.media_type === "video" && (
          <div className="flex h-full flex-col items-center justify-center gap-1.5 bg-secondary/70 p-3 text-muted-foreground">
            <Play className="h-8 w-8 text-primary opacity-85" aria-hidden />
            <span className="text-[10px] font-medium uppercase tracking-wider">Video memory</span>
          </div>
        )}
        {item.kind === "message" && (
          <div className="relative flex h-full flex-col justify-center bg-gradient-to-b from-card via-secondary/25 to-secondary/45 px-4 py-3.5 text-center">
            <span
              aria-hidden="true"
              className="pointer-events-none mx-auto mb-0.5 select-none font-serif text-2xl leading-none text-gold/45"
            >
              &ldquo;
            </span>
            <p className="font-serif italic text-base font-medium leading-snug text-primary line-clamp-2 sm:text-lg">
              {item.title}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-foreground/75 line-clamp-3 sm:line-clamp-4">
              {item.content}
            </p>
          </div>
        )}
      </div>
      <div className="shrink-0 border-t border-gold/15 bg-card px-2.5 py-1.5">
        <p
          className={
            item.authorName === DELETED_USER_DISPLAY_NAME
              ? "truncate text-[11px] italic text-muted-foreground sm:text-xs"
              : "truncate text-[11px] font-medium text-primary/90 sm:text-xs"
          }
        >
          {item.authorName}
        </p>
      </div>
    </div>
  )
}

export function AnimatedMemoryGrid({
  initialMemories,
  allMemories,
  flipMinSeconds = 4,
  flipMaxSeconds = 7,
}: AnimatedMemoryGridProps) {
  const [displayedMemories, setDisplayedMemories] = useState<MemoryFeedItem[]>(initialMemories)
  const [outgoingMemory, setOutgoingMemory] = useState<{ index: number; item: MemoryFeedItem } | null>(null)
  const [visibleCardCount, setVisibleCardCount] = useState(() =>
    Math.min(INITIAL_VISIBLE_CARDS, initialMemories.length),
  )
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false)
  const [brokenIds, setBrokenIds] = useState<Set<string>>(new Set())

  const markBroken = useCallback((id: string) => {
    setBrokenIds((prev) => {
      if (prev.has(id)) return prev
      const next = new Set(prev)
      next.add(id)
      return next
    })
  }, [])

  const displayedMemoriesRef = useRef(displayedMemories)
  const revealTimerRef = useRef<number | null>(null)

  useEffect(() => {
    displayedMemoriesRef.current = displayedMemories
  }, [displayedMemories])

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)")
    setPrefersReducedMotion(mql.matches)
    const onChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches)
    }
    mql.addEventListener("change", onChange)
    return () => mql.removeEventListener("change", onChange)
  }, [])

  useEffect(() => {
    const initialCount = Math.min(INITIAL_VISIBLE_CARDS, displayedMemories.length)
    setVisibleCardCount(initialCount)

    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current)
      revealTimerRef.current = null
    }

    if (displayedMemories.length <= initialCount) return

    const revealNext = () => {
      setVisibleCardCount((prev) => {
        const next = Math.min(prev + REVEAL_BATCH_SIZE, displayedMemories.length)
        if (next < displayedMemories.length) {
          revealTimerRef.current = window.setTimeout(revealNext, REVEAL_BATCH_INTERVAL_MS)
        } else {
          revealTimerRef.current = null
        }
        return next
      })
    }

    revealTimerRef.current = window.setTimeout(revealNext, REVEAL_BATCH_INTERVAL_MS)

    return () => {
      if (revealTimerRef.current !== null) {
        window.clearTimeout(revealTimerRef.current)
        revealTimerRef.current = null
      }
    }
  }, [displayedMemories.length])

  const getRandomNewMemory = useCallback(() => {
    const displayedIds = new Set(displayedMemoriesRef.current.map((m) => m.id))
    const available = allMemories.filter((m) => !displayedIds.has(m.id))
    if (available.length === 0) return null
    return available[Math.floor(Math.random() * available.length)]
  }, [allMemories])

  const getRandomDelay = useCallback(() => {
    const minMs = Math.max(3, flipMinSeconds) * 1000
    const maxMs = Math.max(minMs + 1000, flipMaxSeconds * 1000)
    return minMs + Math.random() * (maxMs - minMs)
  }, [flipMinSeconds, flipMaxSeconds])

  useEffect(() => {
    if (prefersReducedMotion) return
    if (allMemories.length <= initialMemories.length) return

    let cycleTimer: ReturnType<typeof setTimeout> | null = null
    let clearOutgoingTimer: ReturnType<typeof setTimeout> | null = null

    const doCrossDissolve = () => {
      const nextMemory = getRandomNewMemory()
      const currentList = displayedMemoriesRef.current
      if (!nextMemory || currentList.length === 0) {
        cycleTimer = setTimeout(doCrossDissolve, getRandomDelay())
        return
      }

      const indexToSwap = Math.floor(Math.random() * currentList.length)
      const previousItem = currentList[indexToSwap]

      setOutgoingMemory({ index: indexToSwap, item: previousItem })
      setDisplayedMemories((prev) => {
        const next = [...prev]
        next[indexToSwap] = nextMemory
        return next
      })

      clearOutgoingTimer = setTimeout(() => {
        setOutgoingMemory(null)
        cycleTimer = setTimeout(doCrossDissolve, getRandomDelay())
      }, CROSSFADE_DURATION_MS)
    }

    cycleTimer = setTimeout(doCrossDissolve, getRandomDelay())

    return () => {
      if (cycleTimer) clearTimeout(cycleTimer)
      if (clearOutgoingTimer) clearTimeout(clearOutgoingTimer)
    }
  }, [
    prefersReducedMotion,
    allMemories.length,
    initialMemories.length,
    getRandomNewMemory,
    getRandomDelay,
  ])

  return (
    <div className="mx-auto grid max-w-4xl grid-cols-2 gap-3.5 sm:grid-cols-4 sm:gap-4">
      {displayedMemories.slice(0, visibleCardCount).map((item, index) => {
        const outgoing = outgoingMemory?.index === index ? outgoingMemory.item : null
        return (
          <Link
            key={`slot-${index}`}
            href={item.href}
            className={cn(
              "group relative flex aspect-square flex-col overflow-hidden rounded-xl border border-gold/20 bg-card p-1.5 shadow-xs transition-[border-color,box-shadow] duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-gold/40 hover:shadow-[var(--oe-shadow-lift)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/40",
            )}
          >
            <div className="relative h-full w-full overflow-hidden rounded-lg">
              {outgoing ? (
                <div
                  key={`out-${outgoing.id}`}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-10 animate-memory-out"
                >
                  <MemoryTileInner
                    item={outgoing}
                    priorityIndex={index}
                    isBroken={brokenIds.has(outgoing.id)}
                    onMarkBroken={markBroken}
                  />
                </div>
              ) : null}
              <div
                key={`in-${item.id}`}
                className={cn("h-full w-full", outgoing && "animate-memory-in")}
              >
                <MemoryTileInner
                  item={item}
                  priorityIndex={index}
                  isBroken={brokenIds.has(item.id)}
                  onMarkBroken={markBroken}
                />
              </div>
            </div>
          </Link>
        )
      })}
    </div>
  )
}
