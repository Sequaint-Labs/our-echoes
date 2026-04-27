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

export function AnimatedMemoryGrid({ 
  initialMemories, 
  allMemories, 
  flipMinSeconds = 3,
  flipMaxSeconds = 6
}: AnimatedMemoryGridProps) {
  const [displayedMemories, setDisplayedMemories] = useState<MemoryFeedItem[]>(initialMemories)
  const [visibleCardCount, setVisibleCardCount] = useState(() =>
    Math.min(INITIAL_VISIBLE_CARDS, initialMemories.length),
  )
  const [flippingIndex, setFlippingIndex] = useState<number | null>(null)
  const [isFlippingIn, setIsFlippingIn] = useState(false)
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
  
  // Keep ref in sync
  useEffect(() => {
    displayedMemoriesRef.current = displayedMemories
  }, [displayedMemories])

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

  // Get a random memory that isn't currently displayed
  const getRandomNewMemory = useCallback(() => {
    const displayedIds = new Set(displayedMemoriesRef.current.map(m => m.id))
    const available = allMemories.filter(m => !displayedIds.has(m.id))
    if (available.length === 0) return null
    return available[Math.floor(Math.random() * available.length)]
  }, [allMemories])

  // Calculate random delay based on configurable timing
  const getRandomDelay = useCallback(() => {
    const minMs = flipMinSeconds * 1000
    const maxMs = flipMaxSeconds * 1000
    return minMs + Math.random() * (maxMs - minMs)
  }, [flipMinSeconds, flipMaxSeconds])

  // Single effect to manage the entire flip cycle
  useEffect(() => {
    if (allMemories.length <= initialMemories.length) return

    let timeoutId: NodeJS.Timeout

    const doFlip = () => {
      const newMemory = getRandomNewMemory()
      if (!newMemory || displayedMemoriesRef.current.length === 0) {
        // Schedule next attempt
        timeoutId = setTimeout(doFlip, getRandomDelay())
        return
      }

      // Pick a random card to flip
      const indexToFlip = Math.floor(Math.random() * displayedMemoriesRef.current.length)
      
      // Start flip-out animation
      setFlippingIndex(indexToFlip)
      setIsFlippingIn(false)

      // After flip-out (500ms), swap the content and start flip-in
      setTimeout(() => {
        setDisplayedMemories(prev => {
          const newMemories = [...prev]
          newMemories[indexToFlip] = newMemory
          return newMemories
        })
        setIsFlippingIn(true)
        
        // After flip-in (500ms), reset state and schedule next flip
        setTimeout(() => {
          setFlippingIndex(null)
          setIsFlippingIn(false)
          
          // Schedule next flip with configurable random delay
          timeoutId = setTimeout(doFlip, getRandomDelay())
        }, 500)
      }, 500)
    }

    // Start the first flip after initial delay
    timeoutId = setTimeout(doFlip, getRandomDelay())

    return () => clearTimeout(timeoutId)
  }, [allMemories.length, initialMemories.length, getRandomNewMemory, getRandomDelay])

  return (
    <div className="mx-auto grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
      {displayedMemories.slice(0, visibleCardCount).map((item, index) => (
        <Link
          key={item.id}
          href={item.href}
          className={cn(
            "group flex aspect-square flex-col overflow-hidden rounded-lg border border-gold/20 bg-card shadow-sm transition-shadow hover:shadow-md hover:ring-2 hover:ring-gold/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/40",
            flippingIndex === index && !isFlippingIn && "animate-flip-out",
            flippingIndex === index && isFlippingIn && "animate-flip-in"
          )}
          style={{
            perspective: "1000px",
            transformStyle: "preserve-3d",
          }}
        >
          <div className="relative min-h-0 flex-1 bg-muted">
            {item.kind === "media" && item.media_type === "photo" && (() => {
              const previewSrc = item.thumbnail_url || item.file_url
              const isBroken = !isUsableImageUrl(previewSrc) || brokenIds.has(item.id)
              if (isBroken) {
                return (
                  <div
                    className="flex h-full flex-col items-center justify-center gap-1 bg-secondary/60 p-2 text-muted-foreground"
                    role="img"
                    aria-label="No photo uploaded yet"
                  >
                    <ImageOff className="h-8 w-8 opacity-70" aria-hidden />
                    <span className="text-[10px] font-medium uppercase tracking-wide">No photo</span>
                  </div>
                )
              }
              return (
                <img
                  src={previewSrc}
                  alt={item.preview}
                  loading={index < 2 ? "eager" : "lazy"}
                  decoding="async"
                  fetchPriority={index === 0 ? "high" : "auto"}
                  onError={() => markBroken(item.id)}
                  className="object-cover transition-transform group-hover:scale-105"
                  style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
                />
              )
            })()}
            {item.kind === "media" && item.media_type === "video" && (
              <div className="flex h-full flex-col items-center justify-center gap-1 bg-secondary/80 p-2 text-muted-foreground">
                <Play className="h-8 w-8 text-primary opacity-90" aria-hidden />
                <span className="text-[10px] font-medium uppercase tracking-wide">Video</span>
              </div>
            )}
            {item.kind === "message" && (
              <div className="flex h-full flex-col justify-center bg-secondary/40 p-4 gap-2">
                <p className="text-center text-sm font-bold leading-snug text-foreground line-clamp-2 sm:text-base">
                  {item.title}
                </p>
                <p className="text-center text-xs leading-relaxed text-muted-foreground line-clamp-4 sm:text-sm sm:line-clamp-5">
                  {item.content}
                </p>
              </div>
            )}
          </div>
          <div className="shrink-0 border-t border-gold/15 bg-card px-2 py-1.5">
            <p
              className={
                item.authorName === DELETED_USER_DISPLAY_NAME
                  ? "truncate text-[11px] italic text-muted-foreground sm:text-xs"
                  : "truncate text-[11px] font-medium text-primary sm:text-xs"
              }
            >
              {item.authorName}
            </p>
          </div>
        </Link>
      ))}
    </div>
  )
}
