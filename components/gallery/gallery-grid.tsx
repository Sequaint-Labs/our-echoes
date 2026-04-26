"use client"

import { useState, useEffect, useMemo, useRef } from "react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ChevronLeft, ChevronRight, Play, MessageSquare, Heart, PlayCircle, Filter, X, Link2, ImageOff } from "lucide-react"
import { GallerySlideshow } from "./gallery-slideshow"
import { CommentSection } from "@/components/comments/comment-section"
import { VisuallyHidden } from "@radix-ui/react-visually-hidden"
import { HeartButton } from "@/components/hearts/heart-button"
import type { HeartData } from "@/app/actions/hearts"
import { toast } from "sonner"
import { getAuthorDisplayName, isDeletedAuthor } from "@/lib/users/display-name"

const ITEMS_PER_PAGE = 16
const INITIAL_RENDER_ITEMS = 6
const RENDER_BATCH_SIZE = 2
const RENDER_BATCH_INTERVAL_MS = 100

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
  canViewFamily,
  heartData = {},
  commentCounts = {},
}: GalleryGridProps) {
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
  
  // Get unique contributors for the person filter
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
  
  // Filter media based on selected filters
  const filteredMedia = useMemo(() => {
    let result = media
    
    // Filter by person
    if (personFilter !== "all") {
      result = result.filter((item) => item.profiles?.full_name === personFilter)
    }
    
    // Filter by hearted
    if (showHeartedOnly) {
      result = result.filter((item) => heartData[item.id]?.hasHearted)
    }
    
    return result
  }, [media, personFilter, showHeartedOnly, heartData])
  
  // Reset to page 1 when filters change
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
      const index = filteredMedia.findIndex(item => item.id === initialItem)
      if (index !== -1) {
        // Find the page this item is on and navigate to it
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

  const handleCopyMediaLink = async (mediaId: string) => {
    const url = `${window.location.origin}/gallery?item=${mediaId}`
    try {
      await navigator.clipboard.writeText(url)
      toast.success("Photo link copied")
    } catch {
      toast.error("Could not copy link")
    }
  }

  const hasPhotos = filteredMedia.some(item => item.media_type === "photo")
  const hasActiveFilters = personFilter !== "all" || showHeartedOnly

  return (
    <>
      {/* Filter Controls */}
      <div className="mx-auto max-w-5xl mb-4 px-4 sm:px-0 flex flex-wrap items-center gap-2 sm:gap-3">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Filter className="w-4 h-4" />
          <span className="hidden sm:inline">Filter:</span>
        </div>
        
        {/* Person Filter */}
        <Select value={personFilter} onValueChange={setPersonFilter}>
          <SelectTrigger className="w-[160px] sm:w-[180px] h-9 text-sm">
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
        
        {/* Hearted Filter */}
        <Button
          variant={showHeartedOnly ? "default" : "outline"}
          size="sm"
          onClick={() => setShowHeartedOnly(!showHeartedOnly)}
          className="gap-1.5"
        >
          My
          <Heart className={`w-4 h-4 ${showHeartedOnly ? "fill-current" : ""}`} />
        </Button>
        
        {/* Clear Filters */}
        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setPersonFilter("all")
              setShowHeartedOnly(false)
            }}
            className="gap-1 text-muted-foreground hover:text-foreground"
          >
            <X className="w-4 h-4" />
            Clear
          </Button>
        )}
        
        {/* Results count */}
        <span className="ml-auto text-sm text-muted-foreground">
          {filteredMedia.length} {filteredMedia.length === 1 ? "item" : "items"}
        </span>
      </div>

      {/* Grid - matching Recent Memories style */}
      <div className="mx-auto grid max-w-5xl grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 sm:gap-4">
        {visibleMedia.map((item, idx) => {
          // Calculate the actual index in the filtered media array for lightbox
          const actualIndex = startIndex + idx
          const heartCount = heartData[item.id]?.count ?? 0
          const commentCount = commentCounts[item.id] ?? 0
          const previewImageSrc = item.thumbnail_url || item.file_url
          const isPhotoBroken =
            item.media_type === "photo"
            && (!isUsableImageUrl(previewImageSrc) || brokenIds.has(item.id))
          const isVideoThumbBroken =
            item.media_type === "video"
            && item.thumbnail_url != null
            && (!isUsableImageUrl(item.thumbnail_url) || brokenIds.has(item.id))
          return (
            <button
              key={item.id}
              onClick={() => setSelectedIndex(actualIndex)}
              className="group flex aspect-square flex-col overflow-hidden rounded-lg border border-gold/20 bg-card shadow-sm transition-shadow hover:shadow-md hover:ring-2 hover:ring-gold/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
            >
              <div className="relative min-h-0 flex-1 bg-muted">
                {item.media_type === "video" ? (
                  item.thumbnail_url && !isVideoThumbBroken ? (
                    <>
                      <img
                        src={item.thumbnail_url}
                        alt={item.description || "Shared video memory"}
                        loading={idx < 4 ? "eager" : "lazy"}
                        decoding="async"
                        fetchPriority={idx < 2 ? "high" : "auto"}
                        onError={() => markBroken(item.id)}
                        className="object-cover transition-transform group-hover:scale-105"
                        style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
                      />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                        <Play className="h-10 w-10 text-white drop-shadow-lg" aria-hidden />
                      </div>
                    </>
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center gap-1 bg-secondary/80 p-2 text-muted-foreground">
                      <Play className="h-8 w-8 text-primary opacity-90" aria-hidden />
                      <span className="text-[10px] font-medium uppercase tracking-wide">Video</span>
                    </div>
                  )
                ) : isPhotoBroken ? (
                  <div
                    className="flex h-full flex-col items-center justify-center gap-1 bg-secondary/60 p-2 text-muted-foreground"
                    role="img"
                    aria-label="No photo uploaded yet"
                  >
                    <ImageOff className="h-8 w-8 opacity-70" aria-hidden />
                    <span className="text-[10px] font-medium uppercase tracking-wide">No photo</span>
                  </div>
                ) : (
                  <img
                    src={previewImageSrc}
                    alt={item.description || "Shared memory"}
                    loading={idx < 4 ? "eager" : "lazy"}
                    decoding="async"
                    fetchPriority={idx < 2 ? "high" : "auto"}
                    onError={() => markBroken(item.id)}
                    className="object-cover transition-transform group-hover:scale-105"
                    style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
                  />
                )}
                {/* Family-only indicator */}
                {item.visibility === "family_only" && (
                  <div className="absolute top-2 right-2 bg-hydrangea-dark/80 text-white text-xs px-2 py-0.5 rounded-full flex items-center gap-1">
                    <Heart className="w-3 h-3" />
                    <span>Family</span>
                  </div>
                )}
                {heartCount > 0 && (
                  <div className="pointer-events-none absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/25 px-1.5 py-0.5 text-[10px] font-medium text-white/75 backdrop-blur-[1px]">
                    <Heart className="h-2.5 w-2.5" />
                    <span>{heartCount}</span>
                  </div>
                )}
                {commentCount > 0 && (
                  <div className="pointer-events-none absolute bottom-2 left-[46px] inline-flex items-center gap-1 rounded-full bg-black/25 px-1.5 py-0.5 text-[10px] font-medium text-white/75 backdrop-blur-[1px]">
                    <MessageSquare className="h-2.5 w-2.5" />
                    <span>{commentCount}</span>
                  </div>
                )}
              </div>
              {/* Author footer - matching Recent Memories style */}
              <div className="shrink-0 border-t border-gold/15 bg-card px-2 py-1.5">
                <p
                  className={
                    isDeletedAuthor(item.profiles)
                      ? "truncate text-[11px] italic text-muted-foreground sm:text-xs"
                      : "truncate text-[11px] font-medium text-primary sm:text-xs"
                  }
                >
                  {getAuthorName(item)}
                </p>
              </div>
            </button>
          )
        })}
      </div>

      {/* Bottom Controls - Pagination and Slideshow */}
      <div className="mt-8 flex flex-col items-center justify-center gap-4 px-4">
        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center gap-1 sm:gap-2 flex-wrap justify-center max-w-full">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-2 sm:px-3"
            >
              <ChevronLeft className="w-4 h-4 sm:mr-1" />
              <span className="hidden sm:inline">Previous</span>
            </Button>
            <div className="flex items-center gap-1">
              {/* Show limited page numbers on mobile */}
              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter(page => {
                  // On mobile, show first, last, current, and adjacent pages
                  if (totalPages <= 5) return true
                  if (page === 1 || page === totalPages) return true
                  if (Math.abs(page - currentPage) <= 1) return true
                  return false
                })
                .map((page, idx, arr) => {
                  // Add ellipsis indicators
                  const showEllipsisBefore = idx > 0 && page - arr[idx - 1] > 1
                  return (
                    <span key={page} className="flex items-center gap-1">
                      {showEllipsisBefore && (
                        <span className="text-muted-foreground px-1">...</span>
                      )}
                      <Button
                        variant={page === currentPage ? "default" : "outline"}
                        size="sm"
                        className="w-8 h-8 p-0"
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
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="px-2 sm:px-3"
            >
              <span className="hidden sm:inline">Next</span>
              <ChevronRight className="w-4 h-4 sm:ml-1" />
            </Button>
          </div>
        )}

        {/* Slideshow Button */}
        {hasPhotos && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSlideshowOpen(true)}
            className="gap-2"
          >
            <PlayCircle className="w-4 h-4" />
            Start Slideshow
          </Button>
        )}
      </div>

      {/* Lightbox - Full screen with site theme */}
      <Dialog open={selectedIndex !== null} onOpenChange={(open) => !open && setSelectedIndex(null)}>
        <DialogContent 
          className="!max-w-[calc(100vw-2rem)] sm:!max-w-[calc(100vw-3rem)] w-full !top-[50%] !translate-y-[-50%] max-h-[calc(100vh-2rem)] sm:max-h-[calc(100vh-3rem)] p-0 bg-background border border-gold/30 rounded-lg overflow-hidden [&>button]:text-primary [&>button]:hover:bg-secondary"
          onKeyDown={handleKeyDown}
          aria-describedby={undefined}
        >
          <VisuallyHidden>
            <DialogTitle>
              {selectedItem?.description || "Photo gallery"}
            </DialogTitle>
          </VisuallyHidden>
          
          {selectedItem && (
            <div className="relative w-full h-full flex flex-col lg:flex-row overflow-hidden">
              {/* Left side - Photo/Video area (takes most of the space on desktop) */}
              <div className="flex-1 relative bg-secondary/30 flex items-center justify-center min-h-[40vh] lg:min-h-0">
                {/* Navigation arrows */}
                {selectedIndex !== null && selectedIndex > 0 && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute left-3 z-40 text-primary hover:bg-secondary/80 bg-background/60"
                    onClick={goToPrevious}
                  >
                    <ChevronLeft className="w-6 h-6" />
                  </Button>
                )}
                {selectedIndex !== null && selectedIndex < filteredMedia.length - 1 && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute right-3 z-40 text-primary hover:bg-secondary/80 bg-background/60"
                    onClick={goToNext}
                  >
                    <ChevronRight className="w-6 h-6" />
                  </Button>
                )}

                {/* Media - Large display */}
                <div className="w-full h-full flex items-center justify-center p-4 lg:p-6">
                  {selectedItem.media_type === "video" ? (
                    <video
                      src={selectedItem.file_url}
                      controls
                      className="max-w-full max-h-full rounded-lg shadow-lg"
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
                    <img
                      src={selectedItem.file_url}
                      alt={selectedItem.description || "Shared memory"}
                      onError={() => markBroken(selectedItem.id)}
                      className="h-auto max-h-[calc(100vh-8rem)] w-auto max-w-full rounded-lg object-contain shadow-lg"
                    />
                  )}
                </div>

                {/* Photo counter */}
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-background/80 px-3 py-1 rounded-full text-muted-foreground text-sm border border-gold/20">
                  {(selectedIndex ?? 0) + 1} / {filteredMedia.length}
                </div>
              </div>

              {/* Right side - Details and Comments panel (narrower on desktop) */}
              <div className="w-full lg:w-[320px] lg:shrink-0 border-t lg:border-t-0 lg:border-l border-gold/20 bg-card flex flex-col max-h-[40vh] lg:max-h-full overflow-hidden">
                {/* Header with title and details */}
                <div className="p-4 border-b border-gold/20">
                  <h3 className="mb-1 text-base font-medium text-primary">
                    {selectedItem.description || "A Memory"}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    Shared by{" "}
                    <span className={isDeletedAuthor(selectedItem.profiles) ? "italic" : undefined}>
                      {getAuthorDisplayName(selectedItem.profiles)}
                    </span>
                  </p>
                  {/* Photo date if available */}
                  {selectedItem.photo_date && (
                    <p className="text-sm text-muted-foreground mt-1">
                      {selectedItem.photo_date}
                    </p>
                  )}
                  {/* Location if available */}
                  {selectedItem.location && (
                    <p className="text-sm text-muted-foreground">
                      {selectedItem.location}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground mt-2">
                    Uploaded {new Date(selectedItem.created_at).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "long",
                      year: "numeric"
                    })}
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="mt-1 h-6 px-1.5 text-xs text-muted-foreground/80 hover:text-primary"
                    aria-label="Copy link to this memory"
                    title="Copy link to this memory"
                    onClick={() => handleCopyMediaLink(selectedItem.id)}
                  >
                    <Link2 className="mr-1 h-3 w-3" />
                    Copy link
                  </Button>
                  {selectedItem.visibility === "family_only" && (
                    <div className="mt-2 inline-flex items-center gap-1 bg-hydrangea/10 text-hydrangea-dark text-xs px-2 py-1 rounded-full">
                      <Heart className="w-3 h-3" />
                      <span>Family Only</span>
                    </div>
                  )}
                  
                  {/* Heart button */}
                  <div className="mt-3 pt-3 border-t border-gold/10">
                    <HeartButton
                      contentType="media"
                      contentId={selectedItem.id}
                      initialData={heartData[selectedItem.id] || { count: 0, hasHearted: false, users: [] }}
                    />
                  </div>
                </div>

                {/* Comments section - always visible */}
                <div className="flex-1 overflow-y-auto p-4">
                  <div className="flex items-center gap-2 mb-3">
                    <MessageSquare className="w-4 h-4 text-primary" />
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

      {/* Fullscreen Slideshow */}
      <GallerySlideshow
        media={filteredMedia}
        isOpen={slideshowOpen}
        onClose={() => setSlideshowOpen(false)}
      />
    </>
  )
}
