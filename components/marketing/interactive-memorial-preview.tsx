"use client"

import { useMemo, useState } from "react"
import {
  BookOpen,
  Camera,
  Clock,
  ExternalLink,
  Heart,
  MessageSquare,
  PlayCircle,
  Sparkles,
} from "lucide-react"
import { listPresets } from "@/lib/site-theme/palette-core.mjs"
import { cn } from "@/lib/utils"

type PreviewTab = "front" | "gallery" | "timeline" | "tributes"

type PresetItem = {
  id: string
  label: string
  description: string
  tokens: {
    primary: string
    background: string
    card: string
    muted: string
    border: string
    foreground: string
    accent: string
    gold: string
  }
}

const PREVIEW_TABS: Array<{ id: PreviewTab; label: string; icon: typeof Sparkles }> = [
  { id: "front", label: "Front Page", icon: Sparkles },
  { id: "gallery", label: "Archival Gallery", icon: Camera },
  { id: "timeline", label: "Life Timeline", icon: Clock },
  { id: "tributes", label: "Tributes", icon: BookOpen },
]

const SAMPLE_TIMELINE = [
  {
    year: "1944",
    title: "Born by the North Sea in St Andrews",
    detail: "Grew up collecting sea glass with her brothers and sketching coastal wildflowers.",
  },
  {
    year: "1968",
    title: "First Classroom & Summer Wedding",
    detail: "Began thirty-four years teaching literature and married Arthur in a small stone kirk.",
  },
  {
    year: "1994",
    title: "The Walled Garden Restoration",
    detail: "Turned an overgrown half-acre in East Lothian into a sanctuary for neighbours and grandchildren.",
  },
  {
    year: "2026",
    title: "Remembered Across Three Generations",
    detail: "Celebrated by four grandchildren, former pupils, and friends from every chapter of her life.",
  },
]

const SAMPLE_TRIBUTES = [
  {
    initials: "CM",
    author: "Claire MacLeod · Niece",
    date: "14 April 2026",
    title: "Sunday afternoons at the kitchen table",
    excerpt:
      "Aunt Eleanor never hurried a conversation. You would arrive intending to stay twenty minutes and leave three hours later with warm shortbread wrapped in wax paper, two cuttings from her hydrangea bush, and the quiet sense that everything was going to be alright.",
    hearts: 18,
  },
  {
    initials: "DH",
    author: "Dr David Henderson · Colleague of 22 years",
    date: "11 April 2026",
    title: "The teacher every shy pupil hoped for",
    excerpt:
      "She kept a shelf of worn paperbacks solely to press into the hands of teenagers who had not yet discovered they loved reading. Decades later, former students still wrote to thank her.",
    hearts: 24,
  },
]

export function InteractiveMemorialPreview() {
  const presets = useMemo(() => listPresets() as PresetItem[], [])
  const [selectedPresetId, setSelectedPresetId] = useState<string>(presets[0]?.id ?? "warm-classic")
  const [activeView, setActiveView] = useState<PreviewTab>("front")

  const activePreset = useMemo(
    () => presets.find((p) => p.id === selectedPresetId) ?? presets[0],
    [presets, selectedPresetId],
  )

  const t = activePreset.tokens

  return (
    <div className="space-y-6">
      {/* Controls bar: Palette presets + View tabs */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
            1. Try a Memorial Palette
          </p>
          <div
            role="radiogroup"
            aria-label="Memorial color palettes"
            className="flex flex-wrap items-center gap-2"
          >
            {presets.map((preset) => {
              const selected = preset.id === activePreset.id
              return (
                <button
                  key={preset.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setSelectedPresetId(preset.id)}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all",
                    selected
                      ? "border-primary bg-primary text-primary-foreground shadow-xs"
                      : "border-gold/30 bg-card text-foreground/85 hover:border-primary/50",
                  )}
                >
                  <span className="flex items-center -space-x-1" aria-hidden="true">
                    <span
                      className="h-3 w-3 rounded-full ring-1 ring-black/15"
                      style={{ backgroundColor: preset.tokens.background }}
                    />
                    <span
                      className="h-3 w-3 rounded-full ring-1 ring-black/15"
                      style={{ backgroundColor: preset.tokens.primary }}
                    />
                    <span
                      className="h-3 w-3 rounded-full ring-1 ring-black/15"
                      style={{ backgroundColor: preset.tokens.gold }}
                    />
                  </span>
                  <span>{preset.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
            2. Explore Pages
          </p>
          <div
            role="tablist"
            aria-label="Memorial preview views"
            className="inline-flex flex-wrap rounded-xl border border-gold/25 bg-card p-1 shadow-2xs"
          >
            {PREVIEW_TABS.map((tab) => {
              const Icon = tab.icon
              const isSelected = activeView === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveView(tab.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                    isSelected
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Browser-framed live preview */}
      <div
        className="overflow-hidden rounded-2xl border shadow-lg transition-colors duration-500"
        style={{
          backgroundColor: t.background,
          borderColor: t.border,
          color: t.foreground,
        }}
      >
        {/* Browser window chrome */}
        <div
          className="flex items-center justify-between gap-3 border-b px-4 py-2.5 text-xs transition-colors duration-500"
          style={{
            backgroundColor: t.card,
            borderColor: t.border,
          }}
        >
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full opacity-40" style={{ backgroundColor: t.primary }} />
            <span className="h-2.5 w-2.5 rounded-full opacity-30" style={{ backgroundColor: t.gold }} />
            <span className="h-2.5 w-2.5 rounded-full opacity-25" style={{ backgroundColor: t.foreground }} />
          </div>

          <div
            className="flex items-center gap-1.5 rounded-full border px-3.5 py-1 font-mono text-[11px]"
            style={{
              backgroundColor: t.background,
              borderColor: t.border,
              color: t.foreground,
            }}
          >
            <span className="opacity-60">https://</span>
            <span className="font-semibold" style={{ color: t.primary }}>
              eleanor-vance
            </span>
            <span className="opacity-75">.OurEchoes.org</span>
          </div>

          <span className="hidden text-[11px] opacity-70 sm:inline">
            {activePreset.label} palette
          </span>
        </div>

        {/* Simulated Memorial Top Nav */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3 transition-colors duration-500 sm:px-8"
          style={{ borderColor: `${t.gold}40` }}
        >
          <span className="font-serif text-base font-medium" style={{ color: t.primary }}>
            Eleanor Margaret Vance
          </span>
          <div className="flex items-center gap-1 sm:gap-3 text-xs">
            {(
              [
                ["front", "Home"],
                ["gallery", "Gallery"],
                ["tributes", "Messages"],
                ["timeline", "Timeline"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveView(id)}
                className="rounded-md px-2 py-1 font-medium transition-opacity hover:opacity-100"
                style={{
                  color: activeView === id ? t.primary : t.foreground,
                  opacity: activeView === id ? 1 : 0.68,
                  borderBottom: activeView === id ? `1.5px solid ${t.gold}` : "1.5px solid transparent",
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Active View Canvas */}
        <div className="relative min-h-[420px] px-5 py-8 transition-colors duration-500 sm:px-10 sm:py-10">
          {activeView === "front" && (
            <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
              <p
                className="font-serif italic text-lg sm:text-2xl"
                style={{ color: t.primary, opacity: 0.8 }}
              >
                Celebrating the Life of
              </p>
              <h3
                className="mt-1 font-serif text-3xl font-medium tracking-tight sm:text-5xl"
                style={{ color: t.primary }}
              >
                Eleanor Margaret Vance
              </h3>

              {/* Archival Oval Portrait Illustration */}
              <div className="relative my-6">
                <div
                  className="flex h-48 w-38 items-center justify-center overflow-hidden p-1.5 shadow-md sm:h-56 sm:w-44"
                  style={{
                    borderRadius: "50% / 42%",
                    backgroundColor: t.card,
                    border: `2px solid ${t.gold}70`,
                  }}
                >
                  <div
                    className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden"
                    style={{
                      borderRadius: "50% / 42%",
                      background: `radial-gradient(circle at 50% 35%, ${t.card}, ${t.muted})`,
                    }}
                  >
                    <svg
                      viewBox="0 0 120 150"
                      className="h-full w-full"
                      aria-label=" Botanical archival portrait illustration"
                    >
                      <circle cx="60" cy="54" r="22" fill={t.primary} fillOpacity="0.14" />
                      <path
                        d="M26 138 C 30 98, 90 98, 94 138 Z"
                        fill={t.primary}
                        fillOpacity="0.12"
                      />
                      <g
                        fill="none"
                        stroke={t.gold}
                        strokeOpacity="0.65"
                        strokeWidth="1"
                        strokeLinecap="round"
                      >
                        <path d="M22 126 C 32 108, 42 96, 48 86" />
                        <path d="M98 126 C 88 108, 78 96, 72 86" />
                        <circle cx="60" cy="54" r="25" strokeDasharray="2 3" />
                      </g>
                      <text
                        x="60"
                        y="61"
                        textAnchor="middle"
                        fontFamily="Georgia, serif"
                        fontSize="20"
                        fill={t.primary}
                        opacity="0.78"
                      >
                        EV
                      </text>
                    </svg>
                  </div>
                </div>

                <div
                  className="absolute -bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border px-4 py-1 text-[11px] font-medium uppercase tracking-[0.14em] shadow-xs"
                  style={{
                    backgroundColor: t.card,
                    borderColor: `${t.gold}70`,
                    color: t.foreground,
                  }}
                >
                  12 May 1944 &mdash; 19 March 2026
                </div>
              </div>

              <blockquote
                className="mt-4 max-w-xl font-serif italic text-base leading-relaxed sm:text-xl"
                style={{ color: t.foreground, opacity: 0.88 }}
              >
                &ldquo;She knew the Latin name of every wildflower on the coast, and never let anyone leave her kitchen hungry.&rdquo;
              </blockquote>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveView("tributes")}
                  className="inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-medium shadow-xs transition-opacity hover:opacity-90"
                  style={{
                    backgroundColor: t.primary,
                    color: t.background,
                  }}
                >
                  <Heart className="h-3.5 w-3.5" />
                  Share a Memory
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView("gallery")}
                  className="inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-medium transition-colors"
                  style={{
                    borderColor: t.border,
                    backgroundColor: t.card,
                    color: t.primary,
                  }}
                >
                  <Camera className="h-3.5 w-3.5" />
                  Explore Gallery
                </button>
              </div>
            </div>
          )}

          {activeView === "gallery" && (
            <div className="mx-auto max-w-3xl space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif text-2xl font-medium" style={{ color: t.primary }}>
                    Archival Photo Gallery
                  </h3>
                  <p className="text-xs opacity-75">
                    Natural-aspect prints — vertical portraits and wide family tables are never cropped into squares.
                  </p>
                </div>
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium"
                  style={{ borderColor: t.border, backgroundColor: t.card, color: t.primary }}
                >
                  <PlayCircle className="h-3.5 w-3.5" />
                  Reception Slideshow Ready
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {[
                  {
                    aspect: "aspect-[4/5]",
                    caption: "Botanical sketchbook on the harbour wall",
                    meta: "Summer 1978 · St Andrews",
                    author: "Arthur Vance",
                    hearts: 14,
                  },
                  {
                    aspect: "aspect-[4/3]",
                    caption: "Four generations gathered for Hogmanay dinner",
                    meta: "December 2019 · Edinburgh",
                    author: "Claire MacLeod",
                    hearts: 29,
                  },
                  {
                    aspect: "aspect-[3/4]",
                    caption: "Morning light in the East Lothian walled garden",
                    meta: "June 2023 · Gullane",
                    author: "Callum Vance",
                    hearts: 21,
                  },
                ].map((photo, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col justify-between rounded-xl border p-2 shadow-2xs"
                    style={{ backgroundColor: t.card, borderColor: `${t.gold}55` }}
                  >
                    <div
                      className={cn(
                        "relative flex w-full flex-col justify-between overflow-hidden rounded-lg p-3",
                        photo.aspect,
                      )}
                      style={{
                        background: `linear-gradient(155deg, ${t.muted}, ${t.background} 55%, ${t.accent}30)`,
                      }}
                    >
                      <span
                        className="self-end rounded-full px-2 py-0.5 text-[10px] font-medium"
                        style={{ backgroundColor: `${t.card}e6`, color: t.primary }}
                      >
                        <Heart className="mr-1 inline h-2.5 w-2.5" />
                        {photo.hearts}
                      </span>
                      <div
                        className="rounded-md p-2.5 text-xs backdrop-blur-xs"
                        style={{ backgroundColor: `${t.card}eb`, color: t.foreground }}
                      >
                        <p className="font-serif text-sm font-medium leading-snug" style={{ color: t.primary }}>
                          {photo.caption}
                        </p>
                        <p className="mt-0.5 text-[11px] opacity-75">{photo.meta}</p>
                      </div>
                    </div>
                    <p className="mt-2 px-1 text-[11px] font-medium" style={{ color: t.primary }}>
                      Shared by {photo.author}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeView === "timeline" && (
            <div className="mx-auto max-w-2xl space-y-5">
              <div className="text-center">
                <h3 className="font-serif text-2xl font-medium" style={{ color: t.primary }}>
                  Chapters of a Life Well Lived
                </h3>
                <p className="text-xs opacity-75">
                  Milestones, places, and quiet turning points remembered in order.
                </p>
              </div>

              <div className="relative space-y-4 pl-6 before:absolute before:bottom-2 before:left-2 before:top-2 before:w-px" style={{ borderColor: t.gold }}>
                <div
                  aria-hidden="true"
                  className="absolute bottom-3 left-2 top-3 w-px"
                  style={{ backgroundColor: `${t.gold}80` }}
                />
                {SAMPLE_TIMELINE.map((event) => (
                  <div
                    key={event.year}
                    className="relative rounded-xl border p-4 shadow-2xs"
                    style={{ backgroundColor: t.card, borderColor: `${t.gold}45` }}
                  >
                    <span
                      aria-hidden="true"
                      className="absolute -left-[21px] top-5 h-2.5 w-2.5 rounded-full ring-4"
                      style={{ backgroundColor: t.primary, boxShadow: `0 0 0 3px ${t.background}` }}
                    />
                    <span
                      className="text-[11px] font-semibold uppercase tracking-[0.14em]"
                      style={{ color: t.primary }}
                    >
                      {event.year}
                    </span>
                    <h4 className="mt-0.5 font-serif text-lg font-medium" style={{ color: t.primary }}>
                      {event.title}
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed opacity-85 sm:text-sm">
                      {event.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeView === "tributes" && (
            <div className="mx-auto max-w-3xl space-y-5">
              <div className="text-center">
                <h3 className="font-serif text-2xl font-medium" style={{ color: t.primary }}>
                  Messages &amp; Tributes
                </h3>
                <p className="text-xs opacity-75">
                  Literary tribute cards with generous typography and family moderation.
                </p>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {SAMPLE_TRIBUTES.map((tribute) => (
                  <div
                    key={tribute.author}
                    className="relative rounded-xl border p-5 shadow-2xs"
                    style={{ backgroundColor: t.card, borderColor: `${t.gold}50` }}
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute right-4 top-2 select-none font-serif text-5xl leading-none"
                      style={{ color: `${t.gold}55` }}
                    >
                      &ldquo;
                    </span>
                    <h4
                      className="pr-6 font-serif text-xl font-medium leading-snug"
                      style={{ color: t.primary }}
                    >
                      {tribute.title}
                    </h4>
                    <div className="mt-2 flex items-center gap-2 text-xs opacity-80">
                      <span
                        className="flex h-7 w-7 items-center justify-center rounded-full border font-serif text-[11px] font-semibold"
                        style={{
                          borderColor: `${t.gold}70`,
                          backgroundColor: t.muted,
                          color: t.primary,
                        }}
                      >
                        {tribute.initials}
                      </span>
                      <span>
                        {tribute.author} &bull; {tribute.date}
                      </span>
                    </div>
                    <p className="mt-3 text-xs leading-relaxed opacity-90 sm:text-sm">
                      {tribute.excerpt}
                    </p>
                    <div
                      className="mt-4 flex items-center gap-3 border-t pt-2.5 text-xs opacity-75"
                      style={{ borderColor: `${t.gold}35` }}
                    >
                      <span className="inline-flex items-center gap-1">
                        <Heart className="h-3 w-3" /> {tribute.hearts}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="h-3 w-3" /> Comments
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Precedent Memorial Footer Bar */}
        <div
          className="flex flex-col items-center justify-between gap-2 border-t px-5 py-3.5 text-xs sm:flex-row sm:px-8"
          style={{
            backgroundColor: t.card,
            borderColor: t.border,
            color: t.foreground,
          }}
        >
          <p className="text-center opacity-85 sm:text-left">
            Want to see the real family memorial that inspired OurEchoes.org?
          </p>
          <a
            href="https://peter.tudhopenelson.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-medium underline underline-offset-4 hover:opacity-80"
            style={{ color: t.primary }}
          >
            Visit peter.tudhopenelson.com (Peter Nelson&apos;s memorial)
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  )
}
