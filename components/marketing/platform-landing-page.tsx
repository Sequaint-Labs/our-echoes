"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Eye,
  Heart,
  Lock,
  Pause,
  Play,
  Settings,
  X,
} from "lucide-react"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { EditorialReveal } from "@/components/motion/editorial-reveal"
import { SectionFold } from "@/components/motion/section-fold"
import { FounderBandMotif } from "@/components/marketing/homepage-graphics"
import { InteractiveMemorialPreview } from "@/components/marketing/interactive-memorial-preview"
import { OriginStoryModule } from "@/components/origin-story/origin-story-module"
import type { AccessibleMemorialItem } from "@/components/header-client"
import { suggestMemorialSlugs } from "@/lib/create-flow/slug-suggestions.mjs"
import { generateQrSvg } from "@/lib/qr/qr-svg.mjs"
import { shouldRenderOriginSurface } from "@/lib/origin-story/visibility.mjs"
import type { OriginStoryContent } from "@/lib/platform-settings/origin-story"
import { trackCta } from "@/lib/analytics/cta-tracking"
import { cn } from "@/lib/utils"

type PlatformLandingPageProps = {
  originStory: OriginStoryContent
  userMemorials?: AccessibleMemorialItem[]
}

const HERO_PORTRAIT_STACK = [
  {
    id: "cover",
    kind: "portrait" as const,
    name: "Eleanor Margaret Vance",
    dates: "1944 — 2026",
  },
  {
    id: "dedication",
    kind: "dedication" as const,
    kicker: "Dedication",
    quote:
      "She knew every wildflower along the Fife coast, and never let anyone leave without shortbread.",
    footer: "Front page",
  },
  {
    id: "timeline",
    kind: "timeline" as const,
    kicker: "Timeline",
    rows: [
      { year: "1944", event: "St Andrews" },
      { year: "1968", event: "Taught in Fife" },
      { year: "1994", event: "Walled garden" },
    ],
    footer: "Milestones",
  },
] as const

const HERO_PRINT_STACK = [
  {
    src: "/images/homepage/preview-gallery-coast.jpg",
    alt: "Footpath over coastal dunes by the North Sea",
    caption: "St Andrews coast path, 1989",
    credit: "Added by Arthur Vance",
  },
  {
    src: "/images/homepage/preview-gallery-table.jpg",
    alt: "Handwritten letters, film camera, and morning tea on an oak table",
    caption: "Letters, film camera, and morning tea",
    credit: "Added by Claire MacLeod",
  },
  {
    src: "/images/homepage/preview-gallery-garden.jpg",
    alt: "Blue and white hydrangeas beside a stone garden gate",
    caption: "Hydrangeas by the back gate",
    credit: "Added by Callum Vance",
  },
] as const

const HERO_MEMORY_STACK = [
  {
    kicker: "Written memory",
    quote:
      "Aunt Eleanor never rushed a visit. You stopped by for twenty minutes and left two hours later with shortbread wrapped in foil, cuttings from her hydrangea bush, and a book she insisted you borrow.",
    author: "Claire MacLeod · Niece",
  },
  {
    kicker: "Written memory",
    quote:
      "She kept a shelf of worn paperbacks by her desk for pupils who hadn’t yet met a book they loved. Former students were still writing to her thirty years after leaving school.",
    author: "David Henderson · Colleague",
  },
  {
    kicker: "Written memory",
    quote:
      "In our first Edinburgh flat in 1966 we owned two mismatched armchairs and a kettle, yet Eleanor still made a pot of Sunday lentil soup for half the stair.",
    author: "Moira Fraser · Old friend",
  },
] as const

type ScopedTransitionEl = HTMLElement & {
  startViewTransition?: (cb: () => void) => { ready: Promise<unknown> }
}

function runScopedStackTransition(
  scopeEl: HTMLElement | null,
  update: () => void,
) {
  const el = scopeEl as ScopedTransitionEl | null
  if (
    el &&
    typeof el.startViewTransition === "function" &&
    window.matchMedia("(prefers-reduced-motion: no-preference)").matches
  ) {
    const vt = el.startViewTransition(() => {
      flushSync(update)
    })
    vt.ready.catch(() => {})
    return
  }
  update()
}

type SpecimenId = "qr" | "slideshow" | "privacy"

function buildTenantHref(slug: string, path = "/"): string {
  const cleanPath = path.startsWith("/") ? path : `/${path}`
  if (typeof window === "undefined") {
    return `https://${slug}.ourechoes.org${cleanPath}`
  }
  const host = window.location.host
  const isLocalhost = /(^|\.)localhost(:\d+)?$/i.test(host)
  if (isLocalhost) {
    const port = window.location.port || "3000"
    return `http://${slug}.localhost:${port}${cleanPath}`
  }
  return `https://${slug}.ourechoes.org${cleanPath}`
}

function ChapterNextLink({
  href,
  label,
  direction = "down",
  className,
}: {
  href: string
  label: string
  direction?: "down" | "up"
  className?: string
}) {
  return (
    <div className={cn("mt-7 flex justify-center sm:mt-9 md:mt-10", className)}>
      <a
        href={href}
        className="oe-chapter-skip-link group inline-flex items-center gap-2 rounded-full border border-[#D4E0DA]/80 bg-card/75 text-xs font-medium text-[#435852] shadow-2xs backdrop-blur-[2px] transition-[background-color,border-color,color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[#2C4C46]/45 hover:bg-card hover:text-[#1E3A37] hover:shadow-[var(--oe-shadow-lift)] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#1E3A37] sm:text-[13px]"
      >
        <span>{label}</span>
        {direction === "up" ? (
          <ChevronUp
            aria-hidden="true"
            className="h-3.5 w-3.5 text-[#2C4C46]/80 transition-transform duration-300 group-hover:-translate-y-0.5"
          />
        ) : (
          <ChevronDown
            aria-hidden="true"
            className="h-3.5 w-3.5 text-[#2C4C46]/80 transition-transform duration-300 group-hover:translate-y-0.5"
          />
        )}
      </a>
    </div>
  )
}

const SLIDESHOW_FRAMES = [
  {
    src: "/images/homepage/preview-gallery-garden.jpg",
    caption: "Blue and white hydrangeas by the back gate",
    meta: "East Lothian garden · Added by Callum Vance",
  },
  {
    src: "/images/homepage/preview-gallery-table.jpg",
    caption: "Letters, film camera, and morning tea",
    meta: "Kitchen window · July 2023 · Added by Claire MacLeod",
  },
  {
    src: "/images/homepage/preview-gallery-coast.jpg",
    caption: "Afternoon walk along the North Sea dunes",
    meta: "St Andrews coast path · 1989 · Added by Arthur Vance",
  },
]

const SERVICE_CARDS: Array<{
  id: SpecimenId
  step: string
  timing: string
  title: string
  description: string
  ctaLabel: string
}> = [
  {
    id: "qr",
    step: "01",
    timing: "At the service",
    title: "Back of the printed program",
    description:
      "Download a sharp SVG or PNG QR code for your print shop. Guests point their phone camera at the card and open the page in Safari or Chrome — no app download, no account wall just to read.",
    ctaLabel: "Inspect printed QR card",
  },
  {
    id: "slideshow",
    step: "02",
    timing: "At the reception",
    title: "On a screen in the room",
    description:
      "Plug a laptop into the venue TV and start the full-screen slideshow. Choose a calm seven- or ten-second pace while guests browse or add snapshots from their tables.",
    ctaLabel: "Preview reception slideshow",
  },
  {
    id: "privacy",
    step: "03",
    timing: "In the years after",
    title: "Open to friends, private where needed",
    description:
      "A brother clears out a desk drawer in November. An old university friend writes from abroad. Keep personal family photos restricted to signed-in relatives while leaving the main page open.",
    ctaLabel: "Try public vs. family view",
  },
]

const PLAIN_TERMS = [
  {
    title: "No flower banners or renewal bills",
    summary:
      "Supported by voluntary donations from families who wish to chip in. Nobody will ever email you threatening to take a memorial offline.",
    detail:
      "There is no trial period, storage tier, or annual hosting invoice. Pages stay online whether or not anyone donates.",
  },
  {
    title: "Relatives post right away; strangers wait",
    summary:
      "People who join through your family link publish immediately. Notes from wider acquaintances wait in a review queue until you approve them.",
    detail:
      "If a family invite link ever gets forwarded further than intended, you can rotate it in one click from Memorial Setup without affecting existing members.",
  },
  {
    title: "Family-only privacy per photo",
    summary:
      "Keep personal snapshots visible only to signed-in relatives while leaving the main page open to colleagues and neighbors.",
    detail:
      "Phone uploads also have embedded GPS location coordinates (EXIF metadata) stripped automatically before storage.",
  },
  {
    title: "Full-resolution ZIP backup & open source",
    summary:
      "Export a single ZIP folder containing every original photograph, video, and written message — and inspect or self-host the open-source code anytime.",
    detail:
      "Exports include the full-size uploaded image and video files alongside structured text copies of every story and timeline entry, and the platform itself is published on GitHub under the GNU AGPL v3.0 license.",
  },
]

const BEREAVEMENT_FAQS = [
  {
    q: "Can two or three siblings set up and manage the page together?",
    a: "Yes. Any Memorial Admin can invite brothers, sisters, or spouses as additional admins in Members & Roles. Everyone shares moderation duties and gets notified when new guest notes arrive.",
  },
  {
    q: "What if older relatives aren't comfortable with apps or accounts?",
    a: "Anyone can open the link or scan a program QR code in Safari or Chrome without installing an app. If a relative has photos they can only email or text to you, any admin can upload them on their behalf.",
  },
  {
    q: "Do iPhone HEIC photos and phone videos work from a reception table?",
    a: "Yes. iPhone HEIC images convert automatically to standard JPEG on upload, EXIF GPS coordinates are stripped, and video clips up to 50MB play right inside the gallery.",
  },
  {
    q: "Can we build the page privately weeks before a Celebration of Life?",
    a: "Every new memorial starts in draft mode. Visitors see a placeholder notice while admins upload an early portrait, add dates, and pick a color theme at their own pace.",
  },
  {
    q: "What happens if we want our own offline copy years from now?",
    a: "Open Danger Zone & Export in Memorial Admin anytime to download a complete ZIP archive containing original photos, videos, messages, and timeline milestones.",
  },
]

export function PlatformLandingPage({
  originStory,
  userMemorials = [],
}: PlatformLandingPageProps) {
  const router = useRouter()
  const nameInputRef = useRef<HTMLInputElement | null>(null)
  const coverStackRef = useRef<HTMLDivElement | null>(null)
  const printStackRef = useRef<HTMLDivElement | null>(null)
  const memoryStackRef = useRef<HTMLDivElement | null>(null)
  const [personName, setPersonName] = useState("")
  const [intakeOpen, setIntakeOpen] = useState(false)
  const [heroCoverIndex, setHeroCoverIndex] = useState(0)
  const [heroPrintIndex, setHeroPrintIndex] = useState(0)
  const [heroMemoryIndex, setHeroMemoryIndex] = useState(0)
  const [activeSpecimen, setActiveSpecimen] = useState<SpecimenId | null>(null)
  const [slideshowIndex, setSlideshowIndex] = useState(0)
  const [slideshowPaused, setSlideshowPaused] = useState(false)
  const [privacyPreviewMode, setPrivacyPreviewMode] = useState<"public" | "family">("public")

  const sampleQr = useMemo(
    () =>
      generateQrSvg("https://eleanor-vance.ourechoes.org", {
        ecc: "M",
        margin: 2,
      }),
    [],
  )

  const suggestedSlugs = useMemo(() => suggestMemorialSlugs(personName), [personName])
  const previewSlug = suggestedSlugs[0] || "peter-nelson"

  useEffect(() => {
    if (activeSpecimen !== "slideshow" || slideshowPaused) return
    const prefersMotion = window.matchMedia("(prefers-reduced-motion: no-preference)").matches
    if (!prefersMotion) return
    const timer = window.setInterval(() => {
      setSlideshowIndex((prev) => (prev + 1) % SLIDESHOW_FRAMES.length)
    }, 6000)
    return () => window.clearInterval(timer)
  }, [activeSpecimen, slideshowPaused])

  const handleOpenIntake = () => {
    if (!intakeOpen) {
      setIntakeOpen(true)
      window.setTimeout(() => nameInputRef.current?.focus(), 70)
      return
    }
    nameInputRef.current?.focus()
  }

  const handleHeroIntakeSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = personName.trim()
    trackCta("start_create_memorial", {
      source: "home_hero_intake",
      has_name: Boolean(trimmed),
    })
    if (trimmed) {
      router.push(`/create?personName=${encodeURIComponent(trimmed)}`)
    } else {
      router.push("/create")
    }
  }

  const currentSlide = SLIDESHOW_FRAMES[slideshowIndex] ?? SLIDESHOW_FRAMES[0]
  const showFounderNote = shouldRenderOriginSurface(originStory.homeVisibility)

  return (
    <div id="top" className="scroll-mt-20 relative overflow-x-clip">
      {/* Returning-User Strip */}
      {userMemorials.length > 0 && (
        <section
          aria-label="Your Memorial Spaces"
          className="border-b border-border bg-secondary/70 py-3.5"
        >
          <div className="container mx-auto max-w-6xl px-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                  Your Memorials
                </span>
                <span className="text-xs text-muted-foreground">
                  &middot; Open directly
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {userMemorials.map((m) => (
                  <div
                    key={m.slug}
                    className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs shadow-2xs"
                  >
                    <a
                      href={buildTenantHref(m.slug, "/")}
                      className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
                    >
                      <span>{m.name}</span>
                      <ExternalLink className="h-3 w-3 opacity-70" />
                    </a>
                    <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">
                      {m.role === "memorial_admin" ? "Memorial Admin" : "Contributor"}
                    </span>
                    {m.role === "memorial_admin" && (
                      <a
                        href={buildTenantHref(m.slug, "/admin/site-setup")}
                        className="inline-flex items-center gap-1 border-l border-border pl-2 text-[11px] font-medium text-muted-foreground hover:text-primary"
                        title={`Manage ${m.name}`}
                      >
                        <Settings className="h-3 w-3" />
                        <span>Setup</span>
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 1. HERO: SINGLE-FOCUS LINEN MONOGRAPH COVER + PEEK TO SECTION 2 */}
      <section className="flex min-h-[calc(100svh-10.5rem)] flex-col justify-center bg-background px-4 pt-4 pb-5 sm:px-8 sm:pt-5 sm:pb-6 md:min-h-[calc(100svh-15rem)] lg:px-12 lg:pt-5 lg:pb-6">
        <div className="mx-auto w-full max-w-3xl overflow-hidden rounded-[1.75rem] border border-[#CEDBD3] bg-[#EBF2EE] shadow-xs sm:rounded-[2.25rem] lg:max-w-6xl">
          <div className="grid items-center gap-8 p-5 sm:gap-10 sm:p-10 md:p-12 lg:grid-cols-12 lg:gap-12 lg:p-10 xl:p-11">
            {/* Living Album Triptych (Left 6 cols on desktop; 3 straight-top interactive stacks with angled backing sheets) */}
            <div className="order-2 lg:order-1 lg:col-span-6">
              <div className="relative mx-auto w-full max-w-[475px] py-1.5 lg:max-w-[500px]">
                {/* Top Row: Front-Page Cover Stack + Archival Photo Print Stack */}
                <div className="grid grid-cols-12 items-stretch gap-4 sm:gap-5">
                  {/* 1. Memorial Front Page & Life Stack */}
                  <div ref={coverStackRef} className="oe-card-stack relative col-span-6 h-full">
                    <div
                      aria-hidden="true"
                      className="oe-stack-back-2 pointer-events-none absolute inset-0 translate-x-1.5 translate-y-2 -rotate-[3.2deg] rounded-2xl border border-[#CEDBD3] bg-[#F1F6F3] shadow-2xs"
                    />
                    <div
                      aria-hidden="true"
                      className="oe-stack-back-1 pointer-events-none absolute inset-0 -translate-x-1 translate-y-1.5 rotate-[2.2deg] rounded-2xl border border-[#D4DFD8] bg-[#F7FAF8] shadow-2xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        runScopedStackTransition(coverStackRef.current, () =>
                          setHeroCoverIndex(
                            (prev) => (prev + 1) % HERO_PORTRAIT_STACK.length,
                          ),
                        )
                      }
                      className="oe-collage-card relative z-10 flex h-full w-full cursor-pointer flex-col rounded-2xl border border-[#D4DFD8] bg-[#FAFBF9] p-3 text-left shadow-[0_14px_30px_-14px_rgba(24,44,40,0.18)] sm:p-4"
                    >
                      <div className="grid h-full w-full grid-cols-1">
                        {HERO_PORTRAIT_STACK.map((card, idx) => {
                          const isActive = idx === heroCoverIndex
                          return (
                            <div
                              key={card.id}
                              aria-hidden={!isActive}
                              className={cn(
                                "col-start-1 row-start-1 flex h-full flex-col justify-between transition-opacity duration-200",
                                isActive
                                  ? "visible opacity-100"
                                  : "invisible pointer-events-none opacity-0",
                              )}
                            >
                              {card.kind === "portrait" && (
                                <>
                                  <div className="flex flex-1 flex-col items-center justify-center text-center">
                                    <div
                                      className="mx-auto h-22 w-18 overflow-hidden border-2 border-[#C4A47C]/75 bg-[#EEF3F0] p-1 sm:h-28 sm:w-23 lg:h-30 lg:w-24"
                                      style={{ borderRadius: "50% / 44%" }}
                                    >
                                      <img
                                        src="/images/homepage/preview-portrait.jpg"
                                        alt="Sample portrait of wildflowers in a sunlit ceramic pitcher"
                                        className="oe-collage-photo block h-full w-full object-cover"
                                        style={{ borderRadius: "50% / 44%" }}
                                      />
                                    </div>
                                    <p className="mt-2 font-serif text-[14px] font-medium leading-snug text-[#2C4C46] sm:mt-3 sm:text-[18px]">
                                      {card.name}
                                    </p>
                                  </div>
                                  <div className="mt-2 flex items-center justify-between gap-1 border-t border-[#E6EDE8] pt-1.5 text-[10px] text-[#61736D] sm:text-[11px]">
                                    <span className="uppercase tracking-[0.1em]">
                                      {card.dates}
                                    </span>
                                    <span className="shrink-0 font-mono text-[10px] text-[#788A84]">
                                      {idx + 1}/{HERO_PORTRAIT_STACK.length}
                                    </span>
                                  </div>
                                </>
                              )}

                              {card.kind === "dedication" && (
                                <>
                                  <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8E7351]">
                                      {card.kicker}
                                    </p>
                                    <div className="my-2 h-px w-8 bg-[#C4A47C]/70" />
                                    <p className="font-serif italic text-[13px] leading-relaxed text-[#2C3E39] sm:text-[15px]">
                                      &ldquo;{card.quote}&rdquo;
                                    </p>
                                  </div>
                                  <div className="mt-2 flex items-center justify-between gap-1 border-t border-[#E6EDE8] pt-1.5 text-[10px] text-[#61736D] sm:text-[11px]">
                                    <span>{card.footer}</span>
                                    <span className="shrink-0 font-mono text-[10px] text-[#788A84]">
                                      {idx + 1}/{HERO_PORTRAIT_STACK.length}
                                    </span>
                                  </div>
                                </>
                              )}

                              {card.kind === "timeline" && (
                                <>
                                  <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8E7351]">
                                      {card.kicker}
                                    </p>
                                    <div className="mt-2.5 space-y-2">
                                      {card.rows.map((row) => (
                                        <div
                                          key={row.year}
                                          className="flex items-baseline justify-between gap-1.5 border-b border-[#EDF2EE] pb-1.5 last:border-b-0 last:pb-0"
                                        >
                                          <span className="font-mono text-[10px] font-medium text-[#2C4C46] sm:text-[11px]">
                                            {row.year}
                                          </span>
                                          <span className="truncate font-serif text-[12px] text-[#2A3532] sm:text-[13.5px]">
                                            {row.event}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                  <div className="mt-2 flex items-center justify-between gap-1 border-t border-[#E6EDE8] pt-1.5 text-[10px] text-[#61736D] sm:text-[11px]">
                                    <span>{card.footer}</span>
                                    <span className="shrink-0 font-mono text-[10px] text-[#788A84]">
                                      {idx + 1}/{HERO_PORTRAIT_STACK.length}
                                    </span>
                                  </div>
                                </>
                              )}
                            </div>
                          )
                        })}
                      </div>
                      <span className="sr-only"> (show next card in stack)</span>
                    </button>
                  </div>

                  {/* 2. Stacked Archival Photo Print Stack */}
                  <div ref={printStackRef} className="oe-card-stack relative col-span-6 h-full">
                    <div
                      aria-hidden="true"
                      className="oe-stack-back-2 pointer-events-none absolute inset-0 translate-x-2 translate-y-2 rotate-[3.4deg] rounded-xl border border-[#CEDBD3] bg-[#EFF4F1] shadow-2xs"
                    />
                    <div
                      aria-hidden="true"
                      className="oe-stack-back-1 pointer-events-none absolute inset-0 -translate-x-1 translate-y-1.5 -rotate-[2.2deg] rounded-xl border border-[#D4DFD8] bg-[#F7FAF8] shadow-2xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        runScopedStackTransition(printStackRef.current, () =>
                          setHeroPrintIndex(
                            (prev) => (prev + 1) % HERO_PRINT_STACK.length,
                          ),
                        )
                      }
                      className="oe-collage-card relative z-10 flex h-full w-full cursor-pointer flex-col rounded-xl border border-[#D4DFD8] bg-white p-2 text-left shadow-[0_14px_30px_-14px_rgba(24,44,40,0.18)] sm:p-2.5"
                    >
                      <div className="grid h-full w-full grid-cols-1">
                        {HERO_PRINT_STACK.map((print, idx) => {
                          const isActive = idx === heroPrintIndex
                          return (
                            <div
                              key={print.src}
                              aria-hidden={!isActive}
                              className={cn(
                                "col-start-1 row-start-1 flex h-full flex-col justify-between transition-opacity duration-200",
                                isActive
                                  ? "visible opacity-100"
                                  : "invisible pointer-events-none opacity-0",
                              )}
                            >
                              <div>
                                <div className="overflow-hidden rounded-lg bg-[#E4ECE7]">
                                  <img
                                    src={print.src}
                                    alt={isActive ? print.alt : ""}
                                    className="oe-collage-photo block aspect-[4/3] w-full object-cover"
                                  />
                                </div>
                                <p className="mt-1.5 px-0.5 font-serif italic text-[11px] leading-snug text-[#2C3A36] sm:mt-2 sm:px-1 sm:text-xs">
                                  {print.caption}
                                </p>
                              </div>
                              <div className="mt-1 flex items-center justify-between gap-1 border-t border-[#EEF2EF] px-0.5 pt-1.5 text-[10px] text-[#667772] sm:px-1 sm:text-[11px]">
                                <span className="truncate">{print.credit}</span>
                                <span className="shrink-0 font-mono text-[10px] text-[#788A84]">
                                  {idx + 1}/{HERO_PRINT_STACK.length}
                                </span>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                      <span className="sr-only"> (show next card in stack)</span>
                    </button>
                  </div>
                </div>

                {/* Bottom Row: Warm Linen Written Memories Stack */}
                <div ref={memoryStackRef} className="oe-card-stack relative mt-4 sm:mt-5">
                  <div
                    aria-hidden="true"
                    className="oe-stack-back-2 pointer-events-none absolute inset-0 translate-x-2 translate-y-2 -rotate-[1.6deg] rounded-2xl border border-[#D8CEBC]/85 bg-[#F2EBE0] shadow-2xs"
                  />
                  <div
                    aria-hidden="true"
                    className="oe-stack-back-1 pointer-events-none absolute inset-0 -translate-x-1 translate-y-1.5 rotate-[1.4deg] rounded-2xl border border-[#D8CEBC] bg-[#F7F2E7] shadow-2xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      runScopedStackTransition(memoryStackRef.current, () =>
                        setHeroMemoryIndex(
                          (prev) => (prev + 1) % HERO_MEMORY_STACK.length,
                        ),
                      )
                    }
                    className="oe-collage-card relative z-10 flex w-full cursor-pointer flex-col rounded-2xl border border-[#D8CEBC] bg-[#FBF8F2] p-4 text-left shadow-[0_16px_34px_-16px_rgba(42,35,24,0.18)] sm:px-5 sm:py-4"
                  >
                    <div className="grid w-full grid-cols-1">
                      {HERO_MEMORY_STACK.map((entry, idx) => {
                        const isActive = idx === heroMemoryIndex
                        return (
                          <div
                            key={entry.author}
                            aria-hidden={!isActive}
                            className={cn(
                              "col-start-1 row-start-1 flex h-full flex-col justify-between transition-opacity duration-200",
                              isActive
                                ? "visible opacity-100"
                                : "invisible pointer-events-none opacity-0",
                            )}
                          >
                            <div>
                              <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#8E7351]">
                                {entry.kicker}
                              </p>
                              <p className="mt-1.5 font-serif text-[13px] leading-relaxed text-[#2A3532] sm:text-[14.5px]">
                                &ldquo;{entry.quote}&rdquo;
                              </p>
                            </div>
                            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E6DEC9] pt-2 text-[11px] text-[#66756F] sm:text-xs">
                              <span className="font-medium text-[#2C4C46]">
                                {entry.author}
                              </span>
                              <div className="flex items-center gap-2.5">
                                <span className="font-mono text-[10px]">
                                  eleanor-vance.OurEchoes.org
                                </span>
                                <span className="font-mono text-[10px] text-[#8A7D66]">
                                  {idx + 1}/{HERO_MEMORY_STACK.length}
                                </span>
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                    <span className="sr-only"> (show next card in stack)</span>
                  </button>
                </div>

                <p className="mt-6 px-1 text-[11px] leading-relaxed text-[#556862]">
                  Eleanor Vance and these notes are a fictional example &middot;{" "}
                  <a
                    href="https://peter.tudhopenelson.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[#2C4C46] underline decoration-[#2C4C46]/35 underline-offset-3 transition-colors duration-180 hover:text-[#1E3A37] hover:decoration-[#1E3A37]"
                  >
                    <span>See a real memorial</span>
                    <ExternalLink aria-hidden="true" className="h-3 w-3 opacity-80" />
                  </a>
                </p>
              </div>
            </div>

            {/* Monograph Book-Cover Typography + Progressive Draft Drawer (Right 6 cols) */}
            <div className="order-1 lg:order-2 lg:col-span-6">
              <div className="flex items-center gap-3">
                <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#2C4C46]">
                  OurEchoes.org &middot; Family Archives
                </span>
                <span className="h-px flex-1 max-w-[72px] bg-[#C4A47C]" />
              </div>

              <h1 className="mt-3 max-w-[16ch] font-serif text-[2.15rem] font-medium leading-[1.08] tracking-tight text-[#1A2825] sm:mt-4 sm:text-5xl text-balance">
                Cherish the echoes of the people we miss.
              </h1>

              <p className="mt-3.5 max-w-xl text-[15px] leading-relaxed text-[#465853] sm:mt-4 sm:text-[17px]">
                A college friend remembers their first flat. A cousin in Toronto
                has three snapshots from the seventies. Give everyone who loved
                them one calm place to share their memories. Before or after the
                service, or months later when an old memory surfaces.
              </p>

              <ul
                aria-label="Our commitments"
                className="mt-4 inline-flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-[#C9D8D0] bg-[#F6FAF8]/90 px-3.5 py-2 font-sans text-xs font-semibold tracking-[0.03em] text-[#1E3A37] shadow-2xs sm:text-[13px]"
              >
                <li className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#2C4C46]" />
                  <span>Dignified</span>
                </li>
                <li className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#C4A47C]" />
                  <span>No ads</span>
                </li>
                <li className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#2C4C46]" />
                  <span>No sales</span>
                </li>
              </ul>

              {/* Calm Cover Buttons (Hidden draft bar unfolds cleanly on click) */}
              <div className="mt-5 flex flex-wrap items-center gap-3 sm:mt-7">
                <Button
                  type="button"
                  size="lg"
                  aria-expanded={intakeOpen}
                  aria-controls="hero-intake-drawer"
                  onClick={handleOpenIntake}
                  className="group rounded-full bg-[#2C4C46] px-6 text-white shadow-xs transition-[background-color,border-color,color,box-shadow,scale] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[#233E39] hover:shadow-[var(--oe-shadow-lift)]"
                >
                  Start a memorial
                  <ArrowRight className="ml-2 h-4 w-4 transition-transform duration-200 motion-safe:group-hover:translate-x-0.5" />
                </Button>
                <a
                  href="#example"
                  className="inline-flex h-10 items-center rounded-full border border-[#BFD0C7] bg-[#FAFBF9] px-5 text-sm font-medium text-[#2C4C46] transition-[background-color,border-color,color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[#2C4C46] hover:bg-white hover:shadow-[var(--oe-shadow-lift)]"
                >
                  See a sample page
                </a>
              </div>

              {/* Hidden Inline Draft Drawer */}
              <div
                id="hero-intake-drawer"
                data-open={intakeOpen ? "true" : "false"}
                aria-hidden={!intakeOpen}
                className="oe-drawer"
              >
                <div className="oe-drawer-inner">
                  <form
                    onSubmit={handleHeroIntakeSubmit}
                    className="mt-4 rounded-2xl border border-[#C7D6CE] bg-[#FAFBF9] p-4 shadow-sm sm:p-5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Label
                        htmlFor="hero-person-name"
                        className="font-serif text-base font-medium text-[#1A2825]"
                      >
                        Who are you remembering?
                      </Label>
                      <button
                        type="button"
                        tabIndex={intakeOpen ? 0 : -1}
                        onClick={() => setIntakeOpen(false)}
                        aria-label="Close draft form"
                        className="rounded-md p-1 text-[#5E706A] hover:bg-[#E7EFEA] hover:text-[#1A2825]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row">
                      <Input
                        ref={nameInputRef}
                        id="hero-person-name"
                        name="personName"
                        type="text"
                        tabIndex={intakeOpen ? 0 : -1}
                        value={personName}
                        onChange={(e) => setPersonName(e.target.value)}
                        placeholder="Full name (for example, Peter Nelson)"
                        className="h-11 flex-1 border-[#C6D5CD] bg-white text-base"
                      />
                      <Button
                        type="submit"
                        tabIndex={intakeOpen ? 0 : -1}
                        className="h-11 shrink-0 rounded-lg bg-[#2C4C46] px-5 text-white hover:bg-[#233E39]"
                      >
                        Open private draft
                        <ArrowRight className="ml-2 h-4 w-4" />
                      </Button>
                    </div>
                    <p className="mt-2 text-xs text-[#556761]">
                      Reserves{" "}
                      <span className="font-mono text-[#2C4C46]">
                        {previewSlug}.OurEchoes.org
                      </span>{" "}
                      &middot; Private draft until you publish
                    </p>
                  </form>
                </div>
              </div>
            </div>
          </div>

          {/* Monograph Ledger Strip */}
          <div className="grid grid-cols-2 gap-2.5 border-t border-[#CEDBD3] bg-[#E2ECE7]/80 px-6 py-3.5 text-[11px] text-[#354B46] lg:grid-cols-4 sm:gap-3 sm:px-10 sm:py-3.5 sm:text-xs lg:px-10 xl:px-11">
            <div>
              <span className="font-mono font-medium text-[#2C4C46]">
                name.OurEchoes.org
              </span>{" "}
              &middot; Dedicated address
            </div>
            <div>No app for guests to install</div>
            <div>Printable QR kit for programs</div>
            <div>Full ZIP backup anytime</div>
          </div>
        </div>

        {/* Gentle Scroll Hint Drawing Eye to Peeking Section 2 Lip */}
        <ChapterNextLink
          href="#example"
          label="Explore a sample memorial"
          className="mt-4 sm:mt-5"
        />
      </section>

      {/* 2. INTERACTIVE SAMPLE MEMORIAL (Folds up from blurred 3D edge peek below fold) */}
      <section
        id="example"
        className="scroll-mt-20 px-4 pt-3 pb-8 sm:px-8 sm:pt-4 sm:pb-12 md:pb-14 lg:px-12"
      >
        <SectionFold className="mx-auto max-w-6xl rounded-[1.75rem] border border-[#CFDCD5] border-t-2 border-t-white/85 bg-[#EAF1ED] px-5 py-11 shadow-[0_-22px_50px_-18px_rgba(24,44,40,0.18),0_24px_56px_-24px_rgba(24,44,40,0.11)] sm:rounded-[2.25rem] sm:px-10 sm:py-16 md:px-12 md:py-20 lg:px-14 lg:py-22">
          <div className="mx-auto w-full max-w-5xl">
            <EditorialReveal className="mx-auto mb-9 max-w-2xl text-center sm:mb-11">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Sample memorial
              </p>
              <h2 className="mt-2 font-serif text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
                See how a finished family page reads
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
                Each memorial gets its own web address, like{" "}
                <span className="font-mono text-xs text-foreground">
                  eleanor-vance.OurEchoes.org
                </span>
                . Try another color palette below, or flip between her front page,
                photo album, timeline, and letters from friends.
              </p>
            </EditorialReveal>

            <EditorialReveal variant="unveil" delayMs={90}>
              <InteractiveMemorialPreview />
            </EditorialReveal>
          </div>
        </SectionFold>
        <ChapterNextLink
          href="#how-it-works"
          label="How it works around a service"
        />
      </section>

      {/* 3. AROUND THE SERVICE & BEYOND (Single-focus chapter with interactive cards & specimen stage) */}
      <section id="how-it-works" className="scroll-mt-20 px-4 py-8 sm:px-8 sm:py-12 md:py-14 lg:px-12">
        <SectionFold className="mx-auto max-w-6xl rounded-[1.75rem] border border-[#D5E1DA] border-t-2 border-t-white bg-card px-5 py-11 shadow-[0_-22px_50px_-18px_rgba(24,44,40,0.16),0_24px_56px_-24px_rgba(24,44,40,0.1)] sm:rounded-[2.25rem] sm:px-10 sm:py-16 md:px-12 md:py-20 lg:px-16 lg:py-22">
          <div className="mx-auto w-full max-w-5xl">
          <EditorialReveal className="mx-auto mb-9 max-w-2xl text-center sm:mb-12">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Around the service &amp; beyond
            </p>
            <h2 className="mt-2 font-serif text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
              For the week of the service, and the quiet years after it
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
              Put a small QR code on the back of the program so friends can add
              snapshots that evening. Come back months later when someone finds
              an envelope of old prints in a desk drawer.
            </p>
          </EditorialReveal>

          <div className="grid gap-5 sm:gap-7 md:grid-cols-3 lg:gap-8">
            {SERVICE_CARDS.map((card, idx) => {
              const isSelected = activeSpecimen === card.id
              return (
                <EditorialReveal
                  key={card.id}
                  delayMs={idx * 85}
                >
                  <article
                    data-clickable="true"
                    onClick={() =>
                      setActiveSpecimen((prev) =>
                        prev === card.id ? null : card.id,
                      )
                    }
                    className={cn(
                      "oe-interactive-card flex h-full cursor-pointer flex-col justify-between rounded-2xl border p-6 sm:p-7 lg:p-8",
                      isSelected
                        ? "border-[#2C4C46] bg-[#EDF3F0]/75 shadow-[var(--oe-shadow-lift)]"
                        : "border-border bg-background/80",
                    )}
                  >
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary/80">
                        {card.step} &middot; {card.timing}
                      </p>
                      <h3 className="mt-2 font-serif text-xl font-medium leading-snug text-foreground">
                        {card.title}
                      </h3>
                      <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                        {card.description}
                      </p>
                    </div>

                    <div className="mt-6 border-t border-border/70 pt-3.5">
                      <button
                        type="button"
                        aria-expanded={isSelected}
                        aria-controls="service-specimen-stage"
                        onClick={(e) => {
                          e.stopPropagation()
                          setActiveSpecimen((prev) =>
                            prev === card.id ? null : card.id,
                          )
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-primary underline decoration-primary/40 underline-offset-4 transition-colors duration-180 hover:text-primary/80"
                      >
                        <span>{isSelected ? "Hide preview" : card.ctaLabel}</span>
                        <ArrowRight className="oe-card-arrow h-3.5 w-3.5" />
                      </button>
                    </div>
                  </article>
                </EditorialReveal>
              )
            })}
          </div>

          {/* Interactive Hidden Section Stage */}
          <div
            id="service-specimen-stage"
            data-open={activeSpecimen !== null ? "true" : "false"}
            aria-hidden={activeSpecimen === null}
            className="oe-drawer"
          >
            <div className="oe-drawer-inner">
              {activeSpecimen !== null ? (
                <div className="mt-8 rounded-2xl border border-[#C8D7CF] bg-[#F5F9F7] p-6 shadow-xs sm:p-8">
                  <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-border/80 pb-4">
                    <div className="flex flex-wrap items-center gap-2">
                      {SERVICE_CARDS.map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setActiveSpecimen(tab.id)}
                          className={cn(
                            "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                            activeSpecimen === tab.id
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-card text-foreground/80 hover:border-primary/50",
                          )}
                        >
                          {tab.timing}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveSpecimen(null)}
                      className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs text-muted-foreground hover:bg-card hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                      Close preview
                    </button>
                  </div>

                  {activeSpecimen === "qr" && (
                    <div className="grid items-center gap-8 md:grid-cols-12">
                      <div className="md:col-span-5">
                        <div className="mx-auto max-w-xs rounded-2xl border border-[#D4DFD8] bg-white p-6 text-center shadow-sm">
                          <p className="font-serif italic text-sm text-muted-foreground">
                            Share a memory of
                          </p>
                          <p className="font-serif text-2xl font-medium text-foreground">
                            Eleanor Margaret Vance
                          </p>
                          <p className="mt-0.5 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                            1944 &mdash; 2026
                          </p>
                          <div className="mx-auto my-4 inline-block rounded-xl border border-border bg-white p-2.5 shadow-2xs">
                            <svg
                              viewBox={`0 0 ${sampleQr.viewBoxSize} ${sampleQr.viewBoxSize}`}
                              className="h-28 w-28"
                              shapeRendering="crispEdges"
                              role="img"
                              aria-label="Sample printed memorial QR code"
                            >
                              <rect
                                width={sampleQr.viewBoxSize}
                                height={sampleQr.viewBoxSize}
                                fill="#ffffff"
                              />
                              <path d={sampleQr.pathData} fill="#1E3A37" />
                            </svg>
                          </div>
                          <p className="text-xs leading-relaxed text-muted-foreground">
                            Point your phone camera here &mdash; opens in Safari
                            or Chrome with no app needed.
                          </p>
                        </div>
                      </div>
                      <div className="space-y-4 md:col-span-7">
                        <h4 className="font-serif text-2xl font-medium text-foreground">
                          Ready for print shops and WhatsApp groups
                        </h4>
                        <p className="text-sm leading-relaxed text-muted-foreground">
                          Once you publish, Memorial Setup generates vector SVG
                          files for printers and 1200px PNGs for Word, Pages, or
                          Canva, alongside an editable invitation message you can
                          paste into family chats.
                        </p>
                        <div className="rounded-xl border border-[#DFD5C2] bg-[#FBF8F2] p-4 text-xs leading-relaxed text-[#2C3834]">
                          &ldquo;We&rsquo;ve put together a page for Eleanor
                          where family and friends can look through photographs
                          and add stories they remember:
                          eleanor-vance.OurEchoes.org&rdquo;
                        </div>
                        <Button asChild variant="outline" className="bg-card">
                          <Link href="/for-services">
                            Open the full service guide
                            <ArrowRight className="ml-2 h-4 w-4" />
                          </Link>
                        </Button>
                      </div>
                    </div>
                  )}

                  {activeSpecimen === "slideshow" && (
                    <div className="grid items-center gap-8 md:grid-cols-12">
                      <div className="md:col-span-7">
                        <div className="overflow-hidden rounded-2xl border border-[#2C4C46]/30 bg-[#1B2C29] p-3 text-white shadow-md">
                          <div className="aspect-[16/10] overflow-hidden rounded-xl bg-[#243935]">
                            <img
                              src={currentSlide.src}
                              alt={currentSlide.caption}
                              className="h-full w-full object-cover transition-opacity duration-500"
                            />
                          </div>
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
                            <div>
                              <p className="font-serif italic text-sm text-[#EDF3F0]">
                                {currentSlide.caption}
                              </p>
                              <p className="text-[11px] text-[#B5C8C2]">
                                {currentSlide.meta}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                aria-label="Previous slideshow photograph"
                                onClick={() =>
                                  setSlideshowIndex(
                                    (prev) =>
                                      (prev - 1 + SLIDESHOW_FRAMES.length) %
                                      SLIDESHOW_FRAMES.length,
                                  )
                                }
                                className="rounded-md border border-white/20 bg-white/10 p-1.5 hover:bg-white/20"
                              >
                                <ChevronLeft className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setSlideshowPaused((p) => !p)}
                                className="inline-flex items-center gap-1 rounded-md border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-medium hover:bg-white/20"
                              >
                                {slideshowPaused ? (
                                  <>
                                    <Play className="h-3 w-3" />
                                    Play
                                  </>
                                ) : (
                                  <>
                                    <Pause className="h-3 w-3" />
                                    Pause
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                aria-label="Next slideshow photograph"
                                onClick={() =>
                                  setSlideshowIndex(
                                    (prev) =>
                                      (prev + 1) % SLIDESHOW_FRAMES.length,
                                  )
                                }
                                className="rounded-md border border-white/20 bg-white/10 p-1.5 hover:bg-white/20"
                              >
                                <ChevronRight className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="space-y-3 md:col-span-5">
                        <h4 className="font-serif text-2xl font-medium text-foreground">
                          Designed for a venue screen
                        </h4>
                        <p className="text-sm leading-relaxed text-muted-foreground">
                          Every gallery has a full-screen slideshow mode with
                          slow cross-dissolve pacing and keyboard controls. New
                          photographs approved during the afternoon appear in
                          the album right away.
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Showing slide {slideshowIndex + 1} of{" "}
                          {SLIDESHOW_FRAMES.length} &middot; 6-second preview
                        </p>
                      </div>
                    </div>
                  )}

                  {activeSpecimen === "privacy" && (
                    <div className="grid items-center gap-8 md:grid-cols-12">
                      <div className="md:col-span-7">
                        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
                          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                            <span className="font-mono text-xs text-primary">
                              eleanor-vance.OurEchoes.org
                            </span>
                            <div className="inline-flex rounded-lg border border-border bg-background p-0.5 text-xs">
                              <button
                                type="button"
                                onClick={() => setPrivacyPreviewMode("public")}
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors",
                                  privacyPreviewMode === "public"
                                    ? "bg-primary text-primary-foreground"
                                    : "text-muted-foreground hover:text-foreground",
                                )}
                              >
                                <Eye className="h-3 w-3" />
                                Public visitor
                              </button>
                              <button
                                type="button"
                                onClick={() => setPrivacyPreviewMode("family")}
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors",
                                  privacyPreviewMode === "family"
                                    ? "bg-primary text-primary-foreground"
                                    : "text-muted-foreground hover:text-foreground",
                                )}
                              >
                                <Lock className="h-3 w-3" />
                                Signed-in relative
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div className="rounded-xl border border-border bg-background p-2">
                              <img
                                src="/images/homepage/preview-gallery-coast.jpg"
                                alt="Public coastal snapshot"
                                className="aspect-[4/3] w-full rounded-lg object-cover"
                              />
                              <p className="mt-2 text-xs font-medium text-foreground">
                                St Andrews coast &middot; Public
                              </p>
                            </div>
                            <div className="relative overflow-hidden rounded-xl border border-border bg-background p-2">
                              <img
                                src="/images/homepage/preview-gallery-table.jpg"
                                alt="Family-only morning letters snapshot"
                                className={cn(
                                  "aspect-[4/3] w-full rounded-lg object-cover transition-all duration-300",
                                  privacyPreviewMode === "public"
                                    ? "blur-sm brightness-90"
                                    : "blur-0 brightness-100",
                                )}
                              />
                              {privacyPreviewMode === "public" ? (
                                <div className="absolute inset-x-4 top-8 rounded-lg bg-[#1E3A37]/90 px-2.5 py-1 text-center text-[11px] font-medium text-white shadow-xs">
                                  Family-only snapshot
                                </div>
                              ) : null}
                              <p className="mt-2 flex items-center gap-1 text-xs font-medium text-foreground">
                                {privacyPreviewMode === "family" ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                                ) : (
                                  <Lock className="h-3 w-3 text-muted-foreground" />
                                )}
                                {privacyPreviewMode === "family"
                                  ? "Morning letters · Unlocked for family"
                                  : "Hidden until relative signs in"}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="space-y-3 md:col-span-5">
                        <h4 className="font-serif text-2xl font-medium text-foreground">
                          Keep tender moments within the family circle
                        </h4>
                        <p className="text-sm leading-relaxed text-muted-foreground">
                          Anyone contributing a photograph or story can mark it{" "}
                          <span className="font-medium text-foreground">
                            Family only
                          </span>
                          . Colleagues and neighbors still see public tributes,
                          while signed-in relatives see the full archive &mdash;
                          plus one-click ZIP export whenever you want a copy.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </div>
          </div>
        </SectionFold>
        <ChapterNextLink
          href={showFounderNote ? "#founder-note" : "#plain-terms"}
          label={
            showFounderNote
              ? "Why we built OurEchoes"
              : "What you won’t have to worry about"
          }
        />
      </section>

      {/* 4. FOUNDER'S NOTE (Deep botanical slate chapter sheet) */}
      {showFounderNote ? (
        <section id="founder-note" className="scroll-mt-20 px-4 py-8 sm:px-8 sm:py-12 md:py-14 lg:px-12">
          <SectionFold className="relative mx-auto max-w-6xl overflow-hidden rounded-[1.75rem] border border-[#2B4F4A] border-t-2 border-t-[#52827A]/60 bg-[#1E3A37] px-6 py-14 text-[#F4F7F5] shadow-[0_-22px_50px_-18px_rgba(18,35,32,0.26),0_24px_56px_-24px_rgba(18,35,32,0.2)] sm:rounded-[2.25rem] sm:px-12 sm:py-20 md:px-16 md:py-24">
            <FounderBandMotif className="absolute -bottom-6 right-0 h-56 w-64" />
            <div className="relative z-10 mx-auto max-w-4xl">
              <EditorialReveal variant="unveil">
                <OriginStoryModule content={originStory} variant="dark" />
              </EditorialReveal>
            </div>
          </SectionFold>
          <ChapterNextLink
            href="#plain-terms"
            label="What you won’t have to worry about"
          />
        </section>
      ) : null}

      {/* 5. PLAIN TERMS (2x2 Generously Spaced Cards with Tactile Hover & Native <details>) */}
      <section id="plain-terms" className="scroll-mt-20 bg-background px-4 py-8 sm:px-8 sm:py-12 md:py-14 lg:px-12">
        <SectionFold className="mx-auto max-w-6xl rounded-[1.75rem] border border-[#D5E1DA] border-t-2 border-t-white bg-[#F6F9F7] px-5 py-11 shadow-[0_-22px_50px_-18px_rgba(24,44,40,0.16),0_24px_56px_-24px_rgba(24,44,40,0.1)] sm:rounded-[2.25rem] sm:px-10 sm:py-16 md:px-12 md:py-20 lg:px-16 lg:py-22">
          <div className="mx-auto w-full max-w-5xl">
          <EditorialReveal className="mx-auto mb-9 max-w-2xl text-center sm:mb-12">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Plain terms
            </p>
            <h2 className="mt-2 font-serif text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
              What you won&rsquo;t have to worry about
            </h2>
          </EditorialReveal>

          <div className="grid gap-5 sm:gap-7 md:grid-cols-2 lg:gap-8">
            {PLAIN_TERMS.map((item, idx) => (
              <EditorialReveal
                key={item.title}
                delayMs={idx * 75}
                className="oe-interactive-card rounded-2xl border border-border bg-card p-6 shadow-2xs sm:p-7 lg:p-8"
              >
                <h3 className="font-serif text-xl font-medium text-foreground">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {item.summary}
                </p>
                <details className="editorial-disclosure mt-4 text-xs text-primary">
                  <summary className="font-medium hover:text-primary/80">
                    How this works
                  </summary>
                  <div className="editorial-disclosure-body mt-2.5 border-l-2 border-[#C4A47C]/70 pl-3 leading-relaxed text-muted-foreground">
                    <p>{item.detail}</p>
                  </div>
                </details>
              </EditorialReveal>
            ))}
          </div>
          </div>
        </SectionFold>
        <ChapterNextLink
          href="#questions"
          label="Questions families often ask"
        />
      </section>

      {/* 6. COMMON QUESTIONS + CALM CLOSING */}
      <section id="questions" className="scroll-mt-20 px-4 pt-8 pb-16 sm:px-8 sm:pt-12 sm:pb-22 md:pt-14 md:pb-26 lg:px-12">
        <SectionFold className="mx-auto max-w-6xl rounded-[1.75rem] border border-[#D5E1DA] border-t-2 border-t-white bg-[#EEF3F0]/80 px-5 py-12 shadow-[0_-22px_50px_-18px_rgba(24,44,40,0.16),0_24px_56px_-24px_rgba(24,44,40,0.1)] sm:rounded-[2.25rem] sm:px-10 sm:py-16 md:px-12 md:py-20 lg:px-16 lg:py-22">
          <div className="mx-auto max-w-3xl">
            <EditorialReveal className="mb-10 text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Common questions
              </p>
              <h2 className="mt-2 font-serif text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
                Questions families often ask
              </h2>
            </EditorialReveal>

            <EditorialReveal className="rounded-2xl border border-border bg-card px-6 py-2 shadow-2xs">
              <Accordion type="single" collapsible className="w-full">
                {BEREAVEMENT_FAQS.map((faq, index) => (
                  <AccordionItem
                    key={index}
                    value={`faq-${index}`}
                    className="border-border"
                  >
                    <AccordionTrigger className="py-5 font-serif text-lg font-medium text-foreground hover:text-primary hover:no-underline">
                      {faq.q}
                    </AccordionTrigger>
                    <AccordionContent className="pb-5 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
                      {faq.a}
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </EditorialReveal>

            <EditorialReveal
              variant="unveil"
              className="mt-12 rounded-2xl border border-border bg-card p-8 text-center shadow-xs sm:mt-16 sm:p-10"
            >
              <h2 className="font-serif text-3xl font-medium text-foreground sm:text-4xl">
                Begin whenever you&rsquo;re ready
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                All you need right now is their name. Dates, photographs, and
                invitations can wait until you want to add them.
              </p>
              <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Button
                  asChild
                  size="lg"
                  className="rounded-full bg-primary px-7 text-primary-foreground shadow-xs transition-[background-color,border-color,color,box-shadow,scale] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-primary/90 hover:shadow-[var(--oe-shadow-lift)]"
                  onClick={() =>
                    trackCta("start_create_memorial", {
                      source: "home_closing_cta",
                    })
                  }
                >
                  <Link href="/create">
                    <Heart className="mr-2 h-4 w-4" />
                    Start a memorial
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="rounded-full transition-[background-color,border-color,color,box-shadow,scale] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:shadow-[var(--oe-shadow-lift)]"
                >
                  <Link href="/for-services">Read the service guide</Link>
                </Button>
              </div>
            </EditorialReveal>
          </div>
        </SectionFold>
        <ChapterNextLink href="#top" label="Back to top" direction="up" />
      </section>
    </div>
  )
}
