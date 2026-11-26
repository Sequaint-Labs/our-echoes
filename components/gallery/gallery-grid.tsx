"use client"

import { useState, useEffect, useMemo, useRef } from "react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  ChevronLeft,
  ChevronRight,
  Play,
  MessageSquare,
  Heart,
  PlayCircle,
  Filter,
  X,
  ImageOff,
  LayoutGrid,
  Columns3,
} from "lucide-react"
import { ShareDropdown } from "@/components/sharing/share-dropdown"
import { GallerySlideshow } from "./gallery-slideshow"
import { CommentSection } from "@/components/comments/comment-section"
import { VisuallyHidden } from "@radix-ui/react-visually-hidden"
import { HeartButton } from "@/components/hearts/heart-button"
import type { HeartData } from "@/app/actions/hearts"
import { getAuthorDisplayName, isDeletedAuthor } from "@/lib/users/display-name"
import { cn } from "@/lib/utils"

const ITEMS_PER_PAGE = 16
const INITIAL_RENDER_ITEMS = 8
const RENDER_BATCH_SIZE = 4
const RENDER_BATCH_INTERVAL_MS = 90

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

interface MediaItem {
  id: string
  file_url: string
  thumbnail_url: string | null
  description: string | null
  media_type: "photo" | "video"
  visibility: "public" | "family_only"
  created_at: string
  photo_date: string | null
  location: string | null
  is_date_approximate: boolean | null
  profiles: { full_name: string | null } | null
}

interface GalleryGridProps {
  media: MediaItem[]
  initialItem?: string
  canViewFamily?: boolean
  heartData?: Record<string, HeartData>
  commentCounts?: Record<string, number>
}

export function GalleryGrid({
  media,
  initialItem,
  heartData = {},
  commentCounts = {},
}: GalleryGridProps) {
  const [layoutMode, setLayoutMode] = useState<"archival" | "uniform">("archival")
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const [currentPage, setCurrentPage] = useState(1)
  const [visibleItemCount, setVisibleItemCount] = useState(INITIAL_RENDER_ITEMS)
  const [slideshowOpen, setSlideshowOpen] = useState(false)
  const [personFilter, setPersonFilter] = useState<string>("all")
  const [showHeartedOnly, setShowHeartedOnly] = useState(false)
  const [brokenIds, setBrokenIds] = useState<Set<string>>(new Set())
  const markBroken = (id: string) =>
    setBrokenIds((prev) => {
      if (prev.has(id)) return prev
      const next = new Set(prev)
      next.add(id)
      return next
    })
  const progressiveTimerRef = useRef<number | null>(null)

  const contributors = useMemo(() => {
    const uniqueNames = new Set<string>()
    media.forEach((item) => {
      const name = item.profiles?.full_name?.trim()
      if (name && name.length > 0) {
        uniqueNames.add(name)
      }
    })
    return Array.from(uniqueNames).sort()
  }, [media])

  const filteredMedia = useMemo(() => {
    let result = media

    if (personFilter !== "all") {
      result = result.filter((item) => item.profiles?.full_name === personFilter)
    }

    if (showHeartedOnly) {
      result = result.filter((item) => heartData[item.id]?.hasHearted)
    }

    return result
  }, [media, personFilter, showHeartedOnly, heartData])

  useEffect(() => {
    setCurrentPage(1)
  }, [personFilter, showHeartedOnly])

  const totalPages = Math.ceil(filteredMedia.length / ITEMS_PER_PAGE)
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE
  const endIndex = startIndex + ITEMS_PER_PAGE
  const currentMedia = filteredMedia.slice(startIndex, endIndex)
  const visibleMedia = currentMedia.slice(0, visibleItemCount)

  useEffect(() => {
    if (initialItem) {
      const index = filteredMedia.findIndex((item) => item.id === initialItem)
      if (index !== -1) {
        const page = Math.floor(index / ITEMS_PER_PAGE) + 1
        setCurrentPage(page)
        setSelectedIndex(index)
      }
    }
  }, [initialItem, filteredMedia])

  useEffect(() => {
    const initialCount = Math.min(INITIAL_RENDER_ITEMS, currentMedia.length)
    setVisibleItemCount(initialCount)

    if (progressiveTimerRef.current !== null) {
      window.clearTimeout(progressiveTimerRef.current)
      progressiveTimerRef.current = null
    }

    if (currentMedia.length <= initialCount) return

    const revealNextBatch = () => {
      setVisibleItemCount((prev) => {
        const nextCount = Math.min(prev + RENDER_BATCH_SIZE, currentMedia.length)
        if (nextCount < currentMedia.length) {
          progressiveTimerRef.current = window.setTimeout(revealNextBatch, RENDER_BATCH_INTERVAL_MS)
        } else {
          progressiveTimerRef.current = null
        }
        return nextCount
      })
    }

    progressiveTimerRef.current = window.setTimeout(revealNextBatch, RENDER_BATCH_INTERVAL_MS)

    return () => {
      if (progressiveTimerRef.current !== null) {
        window.clearTimeout(progressiveTimerRef.current)
        progressiveTimerRef.current = null
      }
    }
  }, [currentMedia.length, currentPage])

  const selectedItem = selectedIndex !== null ? filteredMedia[selectedIndex] : null

  const goToPrevious = () => {
    if (selectedIndex !== null && selectedIndex > 0) {
      setSelectedIndex(selectedIndex - 1)
    }
  }

  const goToNext = () => {
    if (selectedIndex !== null && selectedIndex < filteredMedia.length - 1) {
      setSelectedIndex(selectedIndex + 1)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") goToPrevious()
    if (e.key === "ArrowRight") goToNext()
    if (e.key === "Escape") setSelectedIndex(null)
  }

  const getAuthorName = (item: MediaItem) => getAuthorDisplayName(item.profiles)

  const getMediaShareUrl = (mediaId: string) =>
    typeof window !== "undefined"
      ? `${window.location.origin}/gallery?item=${mediaId}`
      : `/gallery?item=${mediaId}`

  const hasPhotos = filteredMedia.some((item) => item.media_type === "photo")
  const hasActiveFilters = personFilter !== "all" || showHeartedOnly

  return (
    <>
      <div className="mx-auto mb-6 flex max-w-6xl flex-wrap items-center gap-2 sm:gap-3">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Filter className="h-4 w-4" />
          <span className="hidden sm:inline">Filter:</span>
        </div>

        <Select value={personFilter} onValueChange={setPersonFilter}>
          <SelectTrigger className="h-9 w-[160px] text-sm sm:w-[185px]">
            <SelectValue placeholder="All contributors" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All contributors</SelectItem>
            {contributors.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button
          variant={showHeartedOnly ? "default" : "outline"}
          size="sm"
          onClick={() => setShowHeartedOnly(!showHeartedOnly)}
          className="h-9 gap-1.5"
        >
          Saved
          <Heart className={cn("h-3.5 w-3.5", showHeartedOnly && "fill-current")} />
        </Button>

        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setPersonFilter("all")
              setShowHeartedOnly(false)
            }}
            className="h-9 gap-1 text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
            Clear
          </Button>
        )}

        <div className="ml-auto flex items-center gap-3">
          {hasPhotos && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSlideshowOpen(true)}
              className="hidden h-9 gap-1.5 border-gold/30 sm:inline-flex"
            >
              <PlayCircle className="h-4 w-4 text-primary" />
              Slideshow
            </Button>
          )}

          <div
            role="group"
            aria-label="Gallery layout style"
            className="inline-flex items-center rounded-lg border border-gold/25 bg-card p-0.5 shadow-2xs"
          >
            <button
              type="button"
              onClick={() => setLayoutMode("archival")}
              aria-pressed={layoutMode === "archival"}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                layoutMode === "archival"
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Columns3 className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Archival Prints</span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode("uniform")}
              aria-pressed={layoutMode === "uniform"}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                layoutMode === "uniform"
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Uniform Grid</span>
            </button>
          </div>

          <span className="text-xs text-muted-foreground sm:text-sm">
            {filteredMedia.length} {filteredMedia.length === 1 ? "memory" : "memories"}
          </span>
        </div>
      </div>

      <div
        className={cn(
          "mx-auto max-w-6xl",
          layoutMode === "archival"
            ? "columns-2 gap-4 space-y-4 sm:columns-3 lg:columns-4"
            : "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4",
        )}
      >
        {visibleMedia.map((item, idx) => {
          const actualIndex = startIndex + idx
          const heartCount = heartData[item.id]?.count ?? 0
          const commentCount = commentCounts[item.id] ?? 0
          const previewImageSrc =
            layoutMode === "archival"
              ? item.file_url || item.thumbnail_url || ""
              : item.thumbnail_url || item.file_url
          const isPhotoBroken =
            item.media_type === "photo"
            && (!isUsableImageUrl(previewImageSrc) || brokenIds.has(item.id))
          const isVideoThumbBroken =
            item.media_type === "video"
            && item.thumbnail_url != null
            && (!isUsableImageUrl(item.thumbnail_url) || brokenIds.has(item.id))
          const authorName = getAuthorName(item)

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedIndex(actualIndex)}
              className={cn(
                "group relative block w-full overflow-hidden rounded-xl border border-gold/20 bg-card p-1.5 text-left shadow-xs transition-[border-color,box-shadow] duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-gold/45 hover:shadow-[var(--oe-shadow-lift)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/50",
                layoutMode === "archival" && "break-inside-avoid mb-4",
              )}
            >
              <div
                className={cn(
                  "relative w-full overflow-hidden rounded-lg bg-muted/40",
                  layoutMode === "uniform" && "aspect-square",
                )}
              >
                {item.media_type === "video" ? (
                  item.thumbnail_url && !isVideoThumbBroken ? (
                    <div className={cn("relative w-full", layoutMode === "uniform" ? "h-full" : "aspect-[4/3]")}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.thumbnail_url}
                        alt={item.description || `Video shared by ${authorName}`}
                        loading={idx < 4 ? "eager" : "lazy"}
                        decoding="async"
                        fetchPriority={idx < 2 ? "high" : "auto"}
                        onError={() => markBroken(item.id)}
                        className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:scale-[1.02]"
                      />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                        <Play className="h-10 w-10 text-white drop-shadow-lg" aria-hidden />
                      </div>
                    </div>
                  ) : (
                    <div
                      className={cn(
                        "flex flex-col items-center justify-center gap-1.5 bg-secondary/75 p-4 text-muted-foreground",
                        layoutMode === "uniform" ? "h-full" : "aspect-[4/3]",
                      )}
                    >
                      <Play className="h-8 w-8 text-primary opacity-90" aria-hidden />
                      <span className="text-[10px] font-medium uppercase tracking-wider">Video memory</span>
                    </div>
                  )
                ) : isPhotoBroken ? (
                  <div
                    className={cn(
                      "flex flex-col items-center justify-center gap-1.5 bg-secondary/50 p-4 text-muted-foreground",
                      layoutMode === "uniform" ? "h-full" : "aspect-[4/3]",
                    )}
                    role="img"
                    aria-label="No photo uploaded yet"
                  >
                    <ImageOff className="h-8 w-8 opacity-65" aria-hidden />
                    <span className="text-[10px] font-medium uppercase tracking-wider">No photo</span>
                  </div>
                ) : layoutMode === "archival" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={previewImageSrc}
                    alt={item.description || `Photo shared by ${authorName}`}
                    loading={idx < 4 ? "eager" : "lazy"}
                    decoding="async"
                    fetchPriority={idx < 2 ? "high" : "auto"}
                    onError={() => markBroken(item.id)}
                    className="block h-auto w-full rounded-lg transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:scale-[1.02]"
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={previewImageSrc}
                    alt={item.description || `Photo shared by ${authorName}`}
                    loading={idx < 4 ? "eager" : "lazy"}
                    decoding="async"
                    fetchPriority={idx < 2 ? "high" : "auto"}
                    onError={() => markBroken(item.id)}
                    className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:scale-[1.02]"
                  />
                )}

                {item.visibility === "family_only" && (
                  <div className="absolute right-2 top-2 z-10 flex items-center gap-1 rounded-full bg-primary/85 px-2 py-0.5 text-[11px] font-medium text-primary-foreground shadow-xs backdrop-blur-xs">
                    <Heart className="h-2.5 w-2.5" />
                    <span>Family</span>
                  </div>
                )}

                {(heartCount > 0 || commentCount > 0) && (
                  <div className="pointer-events-none absolute bottom-2 right-2 z-10 flex items-center gap-1 transition-opacity duration-200 group-hover:opacity-0 group-focus-visible:opacity-0">
                    {heartCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-xs">
                        <Heart className="h-2.5 w-2.5 fill-current" />
                        {heartCount}
                      </span>
                    )}
                    {commentCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-xs">
                        <MessageSquare className="h-2.5 w-2.5" />
                        {commentCount}
                      </span>
                    )}
                  </div>
                )}

                {/* Subtle gradient hover/focus caption overlay */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col justify-end bg-gradient-to-t from-black/80 via-black/40 to-transparent p-3 pt-10 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100">
                  {item.description ? (
                    <p className="line-clamp-2 font-serif text-sm leading-snug text-white">
                      {item.description}
                    </p>
                  ) : null}
                  <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-white/85">
                    <div className="min-w-0 truncate">
                      <span className={isDeletedAuthor(item.profiles) ? "italic" : "font-medium"}>
                        {authorName}
                      </span>
                      {item.photo_date ? (
                        <span className="text-white/70"> &middot; {item.photo_date}</span>
                      ) : null}
                    </div>
                    {(heartCount > 0 || commentCount > 0) && (
                      <div className="flex shrink-0 items-center gap-2 text-white/90">
                        {heartCount > 0 && (
                          <span className="inline-flex items-center gap-0.5">
                            <Heart className="h-3 w-3 fill-current" />
                            {heartCount}
                          </span>
                        )}
                        {commentCount > 0 && (
                          <span className="inline-flex items-center gap-0.5">
                            <MessageSquare className="h-3 w-3" />
                            {commentCount}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-2 px-1.5 pb-0.5">
                <p
                  className={cn(
                    "truncate text-xs",
                    isDeletedAuthor(item.profiles)
                      ? "italic text-muted-foreground"
                      : "font-medium text-primary/90",
                  )}
                >
                  {authorName}
                </p>
                {item.photo_date ? (
                  <span className="shrink-0 text-[11px] text-muted-foreground">
                    {item.photo_date}
                  </span>
                ) : null}
              </div>
            </button>
          )
        })}
      </div>

      <div className="mt-10 flex flex-col items-center justify-center gap-4 px-4">
        {totalPages > 1 && (
          <div className="flex max-w-full flex-wrap items-center justify-center gap-1 sm:gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-2 sm:px-3"
            >
              <ChevronLeft className="h-4 w-4 sm:mr-1" />
              <span className="hidden sm:inline">Previous</span>
            </Button>
            <div className="flex items-center gap-1">
              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter((page) => {
                  if (totalPages <= 5) return true
                  if (page === 1 || page === totalPages) return true
                  if (Math.abs(page - currentPage) <= 1) return true
                  return false
                })
                .map((page, idx, arr) => {
                  const showEllipsisBefore = idx > 0 && page - arr[idx - 1] > 1
                  return (
                    <span key={page} className="flex items-center gap-1">
                      {showEllipsisBefore && (
                        <span className="px-1 text-muted-foreground">&hellip;</span>
                      )}
                      <Button
                        variant={page === currentPage ? "default" : "outline"}
                        size="sm"
                        className="h-8 w-8 p-0"
                        onClick={() => setCurrentPage(page)}
                      >
                        {page}
                      </Button>
                    </span>
                  )
                })}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="px-2 sm:px-3"
            >
              <span className="hidden sm:inline">Next</span>
              <ChevronRight className="h-4 w-4 sm:ml-1" />
            </Button>
          </div>
        )}

        {hasPhotos && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSlideshowOpen(true)}
            className="gap-2 border-gold/30"
          >
            <PlayCircle className="h-4 w-4 text-primary" />
            Start Reception Slideshow
          </Button>
        )}
      </div>

      <Dialog open={selectedIndex !== null} onOpenChange={(open) => !open && setSelectedIndex(null)}>
        <DialogContent
          className="!max-w-[calc(100vw-2rem)] sm:!max-w-[calc(100vw-3rem)] w-full !top-[50%] !translate-y-[-50%] max-h-[calc(100vh-2rem)] sm:max-h-[calc(100vh-3rem)] p-0 bg-background border border-gold/30 rounded-xl overflow-hidden [&>button]:text-primary [&>button]:hover:bg-secondary"
          onKeyDown={handleKeyDown}
          aria-describedby={undefined}
        >
          <VisuallyHidden>
            <DialogTitle>
              {selectedItem?.description || "Photo gallery"}
            </DialogTitle>
          </VisuallyHidden>

          {selectedItem && (
            <div
              className="relative flex w-full flex-col overflow-hidden lg:flex-row"
              style={{ maxHeight: "calc(100vh - 3rem)" }}
            >
              <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center bg-secondary/30 lg:min-h-0">
                {selectedIndex !== null && selectedIndex > 0 && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute left-3 z-40 bg-background/70 text-primary hover:bg-secondary/90"
                    onClick={goToPrevious}
                    aria-label="Previous memory"
                  >
                    <ChevronLeft className="h-6 w-6" />
                  </Button>
                )}
                {selectedIndex !== null && selectedIndex < filteredMedia.length - 1 && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute right-3 z-40 bg-background/70 text-primary hover:bg-secondary/90"
                    onClick={goToNext}
                    aria-label="Next memory"
                  >
                    <ChevronRight className="h-6 w-6" />
                  </Button>
                )}

                <div className="flex min-h-0 w-full flex-1 items-center justify-center p-4 lg:p-6">
                  {selectedItem.media_type === "video" ? (
                    <video
                      src={selectedItem.file_url}
                      controls
                      className="max-h-full max-w-full rounded-lg shadow-lg"
                      autoPlay
                    />
                  ) : !isUsableImageUrl(selectedItem.file_url) || brokenIds.has(selectedItem.id) ? (
                    <div
                      className="flex h-[40vh] w-full max-w-md flex-col items-center justify-center gap-2 rounded-lg border border-gold/20 bg-secondary/60 text-muted-foreground"
                      role="img"
                      aria-label="No photo uploaded yet"
                    >
                      <ImageOff className="h-12 w-12 opacity-70" aria-hidden />
                      <span className="text-xs font-medium uppercase tracking-wide">No photo</span>
                    </div>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={selectedItem.file_url}
                      alt={selectedItem.description || "Shared memory"}
                      onError={() => markBroken(selectedItem.id)}
                      className="max-h-full max-w-full rounded-lg object-contain shadow-lg"
                    />
                  )}
                </div>

                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border border-gold/20 bg-background/85 px-3 py-1 text-sm text-muted-foreground backdrop-blur-xs">
                  {(selectedIndex ?? 0) + 1} / {filteredMedia.length}
                </div>
              </div>

              <div className="flex max-h-[40vh] w-full flex-col overflow-hidden border-t border-gold/20 bg-card lg:max-h-full lg:w-[340px] lg:shrink-0 lg:border-l lg:border-t-0">
                <div className="border-b border-gold/20 p-5">
                  <h3 className="mb-1.5 font-serif text-lg font-medium leading-snug text-primary">
                    {selectedItem.description || "Shared Memory"}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    Shared by{" "}
                    <span className={isDeletedAuthor(selectedItem.profiles) ? "italic" : "font-medium text-foreground/85"}>
                      {getAuthorDisplayName(selectedItem.profiles)}
                    </span>
                  </p>
                  {selectedItem.photo_date && (
                    <p className="mt-1 text-sm text-muted-foreground">
                      {selectedItem.photo_date}
                    </p>
                  )}
                  {selectedItem.location && (
                    <p className="text-sm text-muted-foreground">
                      {selectedItem.location}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-muted-foreground/80">
                    Added{" "}
                    {new Date(selectedItem.created_at).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                  </p>
                  {selectedItem.visibility === "family_only" && (
                    <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
                      <Heart className="h-3 w-3" />
                      <span>Family Only</span>
                    </div>
                  )}

                  <div className="mt-3 flex items-center gap-1 border-t border-gold/10 pt-3">
                    <HeartButton
                      contentType="media"
                      contentId={selectedItem.id}
                      initialData={heartData[selectedItem.id] || { count: 0, hasHearted: false, users: [] }}
                    />
                    <ShareDropdown
                      url={getMediaShareUrl(selectedItem.id)}
                      title={selectedItem.description || "A shared memory"}
                      variant="ghost"
                      buttonClassName="h-8 w-8 text-muted-foreground/80 hover:text-primary"
                      iconClassName="h-4 w-4"
                    />
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-5">
                  <div className="mb-3 flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-primary" />
                    <h4 className="text-sm font-medium text-primary">Comments</h4>
                  </div>
                  <CommentSection
                    contentType="media"
                    contentId={selectedItem.id}
                    variant="light"
                  />
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <GallerySlideshow
        media={filteredMedia}
        isOpen={slideshowOpen}
        onClose={() => setSlideshowOpen(false)}
      />
    </>
  )
}
