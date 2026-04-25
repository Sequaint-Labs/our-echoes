"use client"

import { useState, useEffect, useCallback } from "react"
import Image from "next/image"
import { X, Pause, Play, ChevronLeft, ChevronRight, Settings, Heart } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

interface MediaItem {
  id: string
  file_url: string
  description: string | null
  media_type: "photo" | "video"
  visibility: "public" | "family_only"
  created_at: string
  photo_date: string | null
  location: string | null
  is_date_approximate: boolean | null
  profiles: { full_name: string } | null
}

interface GallerySlideshowProps {
  media: MediaItem[]
  isOpen: boolean
  onClose: () => void
  startIndex?: number
}

const INTERVAL_OPTIONS = [
  { label: "3 seconds", value: "3000" },
  { label: "5 seconds", value: "5000" },
  { label: "7 seconds", value: "7000" },
  { label: "10 seconds", value: "10000" },
  { label: "15 seconds", value: "15000" },
]

export function GallerySlideshow({ media, isOpen, onClose, startIndex = 0 }: GallerySlideshowProps) {
  const [currentIndex, setCurrentIndex] = useState(startIndex)
  const [isPlaying, setIsPlaying] = useState(true)
  const [interval, setInterval] = useState("5000")
  const [isTransitioning, setIsTransitioning] = useState(false)
  const [showControls, setShowControls] = useState(true)
  const [settingsOpen, setSettingsOpen] = useState(false)

  // Filter to only photos for slideshow
  const photos = media.filter(item => item.media_type === "photo")
  const currentPhoto = photos[currentIndex]

  const goToNext = useCallback(() => {
    setIsTransitioning(true)
    setTimeout(() => {
      setCurrentIndex((prev) => (prev + 1) % photos.length)
      setIsTransitioning(false)
    }, 500)
  }, [photos.length])

  const goToPrevious = useCallback(() => {
    setIsTransitioning(true)
    setTimeout(() => {
      setCurrentIndex((prev) => (prev - 1 + photos.length) % photos.length)
      setIsTransitioning(false)
    }, 500)
  }, [photos.length])

  // Auto-advance slideshow
  useEffect(() => {
    if (!isOpen || !isPlaying || photos.length <= 1) return

    const timer = window.setInterval(() => {
      goToNext()
    }, parseInt(interval))

    return () => window.clearInterval(timer)
  }, [isOpen, isPlaying, interval, goToNext, photos.length])

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case "Escape":
          onClose()
          break
        case "ArrowLeft":
          goToPrevious()
          break
        case "ArrowRight":
          goToNext()
          break
        case " ":
          e.preventDefault()
          setIsPlaying((prev) => !prev)
          break
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [isOpen, onClose, goToNext, goToPrevious])

  // Hide controls after inactivity (but not when settings dropdown is open)
  useEffect(() => {
    if (!isOpen) return

    let timeout: NodeJS.Timeout

    const resetTimeout = () => {
      setShowControls(true)
      clearTimeout(timeout)
      if (!settingsOpen) {
        timeout = setTimeout(() => setShowControls(false), 3000)
      }
    }

    resetTimeout()
    window.addEventListener("mousemove", resetTimeout)
    window.addEventListener("touchstart", resetTimeout)

    return () => {
      clearTimeout(timeout)
      window.removeEventListener("mousemove", resetTimeout)
      window.removeEventListener("touchstart", resetTimeout)
    }
  }, [isOpen, settingsOpen])

  // Reset index when opening
  useEffect(() => {
    if (isOpen) {
      setCurrentIndex(startIndex)
      setIsPlaying(true)
    }
  }, [isOpen, startIndex])

  if (!isOpen || photos.length === 0) return null

  const getAuthorName = (item: MediaItem) => {
    const name = item.profiles?.full_name?.trim()
    return name && name.length > 0 ? name : "Anonymous"
  }

  return (
    <div className="fixed inset-0 z-50 bg-black">
      {/* Main Image */}
      <div className="relative h-full w-full">
        <div
          className={cn(
            "absolute inset-0 transition-opacity duration-500 ease-in-out",
            isTransitioning ? "opacity-0" : "opacity-100"
          )}
        >
          <Image
            src={currentPhoto.file_url}
            alt={currentPhoto.description || "Memory of Peter"}
            fill
            className="object-contain"
            priority
            sizes="100vw"
          />
        </div>

        {/* Top Controls */}
        <div
          className={cn(
            "absolute top-0 left-0 right-0 z-20 flex items-center justify-between p-4 transition-opacity duration-300",
            showControls ? "opacity-100" : "opacity-0 pointer-events-none"
          )}
        >
          <div className="flex items-center gap-2">
            {/* Settings Dropdown */}
            <DropdownMenu open={settingsOpen} onOpenChange={setSettingsOpen}>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-10 w-10 rounded-full bg-black/50 text-white hover:bg-black/70 hover:text-white"
                >
                  <Settings className="h-5 w-5" />
                  <span className="sr-only">Slideshow settings</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-48">
                <DropdownMenuLabel>Slide Duration</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuRadioGroup value={interval} onValueChange={setInterval}>
                  {INTERVAL_OPTIONS.map((option) => (
                    <DropdownMenuRadioItem key={option.value} value={option.value}>
                      {option.label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Play/Pause */}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setIsPlaying(!isPlaying)}
              className="h-10 w-10 rounded-full bg-black/50 text-white hover:bg-black/70 hover:text-white"
            >
              {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
              <span className="sr-only">{isPlaying ? "Pause" : "Play"}</span>
            </Button>
          </div>

          {/* Close Button */}
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="h-10 w-10 rounded-full bg-black/50 text-white hover:bg-black/70 hover:text-white"
          >
            <X className="h-5 w-5" />
            <span className="sr-only">Close slideshow</span>
          </Button>
        </div>

        {/* Navigation Arrows */}
        <div
          className={cn(
            "absolute inset-y-0 left-0 z-10 flex items-center pointer-events-none transition-opacity duration-300",
            showControls ? "opacity-100" : "opacity-0"
          )}
        >
          <Button
            variant="ghost"
            size="icon"
            onClick={goToPrevious}
            className="ml-4 h-12 w-12 rounded-full bg-black/50 text-white hover:bg-black/70 hover:text-white pointer-events-auto"
          >
            <ChevronLeft className="h-8 w-8" />
            <span className="sr-only">Previous</span>
          </Button>
        </div>

        <div
          className={cn(
            "absolute inset-y-0 right-0 z-10 flex items-center pointer-events-none transition-opacity duration-300",
            showControls ? "opacity-100" : "opacity-0"
          )}
        >
          <Button
            variant="ghost"
            size="icon"
            onClick={goToNext}
            className="mr-4 h-12 w-12 rounded-full bg-black/50 text-white hover:bg-black/70 hover:text-white pointer-events-auto"
          >
            <ChevronRight className="h-8 w-8" />
            <span className="sr-only">Next</span>
          </Button>
        </div>

        {/* Bottom Info Overlay */}
        <div
          className={cn(
            "absolute bottom-0 left-0 right-0 z-10 pointer-events-none bg-gradient-to-t from-black/80 via-black/40 to-transparent pt-16 pb-6 px-6 transition-opacity duration-300",
            showControls ? "opacity-100" : "opacity-0"
          )}
        >
          <div className="max-w-3xl mx-auto text-white">
            {currentPhoto.description && (
              <h2 className="text-lg md:text-xl font-medium mb-2">
                {currentPhoto.description}
              </h2>
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/80">
              <span>Shared by {getAuthorName(currentPhoto)}</span>
              {currentPhoto.photo_date && (
                <>
                  <span className="hidden sm:inline">•</span>
                  <span>{currentPhoto.photo_date}</span>
                </>
              )}
              {currentPhoto.location && (
                <>
                  <span className="hidden sm:inline">•</span>
                  <span>{currentPhoto.location}</span>
                </>
              )}
              {currentPhoto.visibility === "family_only" && (
                <span className="inline-flex items-center gap-1 text-hydrangea-light">
                  <Heart className="h-3 w-3" />
                  Family Only
                </span>
              )}
            </div>
            {/* Progress indicator */}
            <div className="mt-4 flex items-center gap-2 text-xs text-white/60">
              <span>{currentIndex + 1} / {photos.length}</span>
              <div className="flex-1 h-0.5 bg-white/20 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-white/60 transition-all duration-300"
                  style={{ width: `${((currentIndex + 1) / photos.length) * 100}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
