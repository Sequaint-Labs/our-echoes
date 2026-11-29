import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { createClient } from "@/lib/supabase/server"
import { Button } from "@/components/ui/button"
import { GoldFlourish } from "@/components/gold-flourish"
import { HydrangeaDecoration } from "@/components/hydrangea-decoration"
import { AnimatedMemoryGrid } from "@/components/home/animated-memory-grid"
import { PlatformLandingPage } from "@/components/marketing/platform-landing-page"
import type { AccessibleMemorialItem } from "@/components/header-client"
import { Camera, MessageSquare, Heart, UserRound } from "lucide-react"
import { getAccessibleSitesForUser } from "@/lib/authz/user-sites"
import { getOriginStorySettings } from "@/lib/platform-settings/origin-story"
import { memorialDisplayName } from "@/lib/site-display/memorial-display-name"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import { formatMemorialDateRange, getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { resolveMemorialPageMetadata } from "@/lib/seo/memorial-metadata"
import { getAuthorDisplayName } from "@/lib/users/display-name"

const RECENT_MEMORIES_MAX = 8
const RECENT_MEMORIES_POOL = 24

type MediaFeedRow = {
  id: string
  file_url: string
  thumbnail_url: string | null
  media_type: "photo" | "video"
  created_at: string
  profiles: { full_name: string | null } | null
}

type MessageFeedRow = {
  id: string
  title: string
  content: string
  created_at: string
  profiles: { full_name: string | null } | null
}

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

type ProfileRelation = { full_name: string | null } | Array<{ full_name: string | null }> | null

const normalizeProfile = (profiles: ProfileRelation): { full_name: string | null } | null => {
  const profile = Array.isArray(profiles) ? profiles[0] ?? null : profiles
  return profile ? { full_name: profile.full_name } : null
}

function profileName(profiles: { full_name: string | null } | null): string {
  return getAuthorDisplayName(profiles)
}

function truncatePreview(text: string, maxLen: number): string {
  const t = text.replace(/\s+/g, " ").trim()
  if (t.length <= maxLen) return t
  return `${t.slice(0, maxLen - 1)}…`
}

function mediaCardAlt(mediaType: "photo" | "video", authorName: string): string {
  const by = authorName.trim() || getAuthorDisplayName(null)
  return mediaType === "video" ? `Video shared by ${by}` : `Photo shared by ${by}`
}

async function getRecentMediaForFeed(siteId: string | null): Promise<MediaFeedRow[]> {
  const supabase = await createClient()
  let query = supabase
    .from("media")
    .select("id, file_url, thumbnail_url, media_type, created_at, profiles(full_name)")
    .eq("status", "approved")
    .eq("visibility", "public")
    .order("created_at", { ascending: false })
    .limit(RECENT_MEMORIES_POOL)

  if (siteId) {
    query = query.eq("site_id", siteId)
  }

  const { data } = await query
  return (data || []).map((row): MediaFeedRow => ({
    id: row.id,
    file_url: row.file_url,
    thumbnail_url: row.thumbnail_url,
    media_type: row.media_type as "photo" | "video",
    created_at: row.created_at,
    profiles: normalizeProfile(row.profiles as ProfileRelation),
  }))
}

async function getRecentMessagesForFeed(siteId: string | null): Promise<MessageFeedRow[]> {
  const supabase = await createClient()
  let query = supabase
    .from("messages")
    .select("id, title, content, created_at, profiles(full_name)")
    .eq("status", "approved")
    .eq("visibility", "public")
    .order("created_at", { ascending: false })
    .limit(RECENT_MEMORIES_POOL)

  if (siteId) {
    query = query.eq("site_id", siteId)
  }

  const { data } = await query
  return (data || []).map((row): MessageFeedRow => ({
    id: row.id,
    title: row.title,
    content: row.content,
    created_at: row.created_at,
    profiles: normalizeProfile(row.profiles as ProfileRelation),
  }))
}

function buildRecentMemoriesFeed(
  media: MediaFeedRow[],
  messages: MessageFeedRow[],
  siteQuery: string,
): MemoryFeedItem[] {
  const items: MemoryFeedItem[] = []
  const galleryPrefix = siteQuery ? `/gallery${siteQuery}&item=` : `/gallery?item=`

  for (const m of media) {
    const authorName = profileName(m.profiles)
    items.push({
      kind: "media",
      id: m.id,
      created_at: m.created_at,
      authorName,
      preview: mediaCardAlt(m.media_type, authorName),
      file_url: m.file_url,
      thumbnail_url: m.thumbnail_url,
      media_type: m.media_type,
      href: `${galleryPrefix}${m.id}`,
    })
  }

  for (const msg of messages) {
    items.push({
      kind: "message",
      id: msg.id,
      created_at: msg.created_at,
      authorName: profileName(msg.profiles),
      title: msg.title,
      content: truncatePreview(msg.content, 150),
      href: `/messages${siteQuery}#${msg.id}`,
    })
  }

  items.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
  return items
}

function splitMemoriesPool(items: MemoryFeedItem[]): {
  initial: MemoryFeedItem[]
  pool: MemoryFeedItem[]
} {
  return {
    initial: items.slice(0, RECENT_MEMORIES_MAX),
    pool: items.slice(0, RECENT_MEMORIES_POOL),
  }
}

async function getFlipSettings(
  siteId: string | null,
): Promise<{ minSeconds: number; maxSeconds: number }> {
  const supabase = await createClient()
  let query = supabase
    .from("site_settings")
    .select("key, value")
    .in("key", ["memory_flip_min_seconds", "memory_flip_max_seconds"])
  if (siteId) {
    query = query.eq("site_id", siteId)
  }
  const { data } = await query

  const settings: Record<string, string> = {}
  for (const row of data || []) {
    settings[row.key] = row.value
  }

  return {
    minSeconds: parseFloat(settings.memory_flip_min_seconds) || 4,
    maxSeconds: parseFloat(settings.memory_flip_max_seconds) || 7,
  }
}

async function getSignedInUserMemorials(): Promise<AccessibleMemorialItem[]> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return []

  const accessible = await getAccessibleSitesForUser(supabase, user.id)
  const active = accessible.memorialMemberships.filter((m) => m.is_active !== false)

  return Promise.all(
    active.slice(0, 12).map(async (m) => {
      const basics = await getMemorialBasics(m.site_id)
      return {
        slug: m.slug,
        name: memorialDisplayName({
          memorialName: basics.memorialName,
          knownAs: basics.memorialKnownAs,
          fallbackSiteName: m.name,
          slug: m.slug,
        }),
        role: m.role,
      }
    }),
  )
}

type HomePageProps = {
  searchParams?:
    | Promise<Record<string, string | string[] | undefined>>
    | Record<string, string | string[] | undefined>
}

export async function generateMetadata({ searchParams }: HomePageProps): Promise<Metadata> {
  return resolveMemorialPageMetadata("/", searchParams)
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const resolvedParams = searchParams ? await searchParams : undefined
  const siteContext = await resolveCurrentSite(resolvedParams)

  if (!siteContext.site) {
    const [originStory, userMemorials] = await Promise.all([
      getOriginStorySettings(),
      getSignedInUserMemorials(),
    ])
    return <PlatformLandingPage originStory={originStory} userMemorials={userMemorials} />
  }

  const siteId = siteContext.site.id
  const siteQuery =
    siteContext.source === "tenant-host" ? "" : `?site=${encodeURIComponent(siteContext.site.slug)}`
  const [mediaRows, messageRows, flipSettings, basics] = await Promise.all([
    getRecentMediaForFeed(siteId),
    getRecentMessagesForFeed(siteId),
    getFlipSettings(siteId),
    getMemorialBasics(siteId),
  ])

  const personName = basics.memorialName ?? siteContext.site.name
  const firstName =
    (basics.memorialKnownAs ?? "").trim()
    || (personName ?? "").trim().split(/\s+/)[0]
    || "them"

  const LEGACY_HERO_PLACEHOLDERS = new Set([
    "/memorial-hero-placeholder.svg",
    "/peter-nelson-hero.png",
  ])
  const rawHeroUrl = (basics.heroImageUrl ?? "").trim()
  const heroImageUrl =
    rawHeroUrl && !LEGACY_HERO_PLACEHOLDERS.has(rawHeroUrl) ? rawHeroUrl : null
  const dateRange = formatMemorialDateRange(basics)
  const heroQuote = basics.heroQuote
  const allMemories = buildRecentMemoriesFeed(mediaRows, messageRows, siteQuery)
  const { initial: recentMemories, pool: memoriesPool } = splitMemoriesPool(allMemories)
  const hasGalleryContent = mediaRows.length > 0
  const hasMessagesContent = messageRows.length > 0

  return (
    <div className="relative">
      {basics.showBotanicalMotifs !== false ? <HydrangeaDecoration /> : null}

      {/* Heirloom Memorial Hero */}
      <section className="relative z-10 overflow-hidden pb-10 pt-12 md:pb-14 md:pt-16">
        <div className="container mx-auto px-4">
          <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
            <p className="font-serif italic text-xl text-primary/75 md:text-3xl text-balance">
              Celebrating the Life of
            </p>
            <h1 className="mt-1.5 font-serif text-4xl font-medium tracking-tight text-primary md:text-6xl text-balance">
              {personName}
            </h1>

            {/* Archival Oval Portrait Frame */}
            <div className="mt-8 mb-7 flex w-full flex-col items-center">
              <div className="relative">
                <div
                  className="rounded-full border border-gold/35 bg-card p-2 shadow-lg"
                  style={{ borderRadius: "50% / 41%" }}
                >
                  <div
                    className="h-72 w-56 overflow-hidden border border-gold/25 bg-secondary/40 md:h-92 md:w-72"
                    style={{ borderRadius: "50% / 41%" }}
                  >
                    {heroImageUrl ? (
                      <Image
                        src={heroImageUrl}
                        alt={personName}
                        width={728}
                        height={911}
                        className="h-full w-full object-cover object-center"
                        priority
                        unoptimized
                      />
                    ) : (
                      <div
                        className="flex h-full w-full items-center justify-center bg-gradient-to-b from-card to-secondary/50"
                        role="img"
                        aria-label={`No portrait uploaded yet for ${personName}`}
                      >
                        <UserRound
                          className="h-28 w-28 text-gold/55 md:h-36 md:w-36"
                          strokeWidth={1.1}
                          aria-hidden="true"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {dateRange ? (
                  <div className="absolute -bottom-3.5 left-1/2 -translate-x-1/2 rounded-full border border-gold/35 bg-card/95 px-5 py-1.5 shadow-sm backdrop-blur-xs">
                    <span className="whitespace-nowrap text-xs font-medium uppercase tracking-[0.14em] text-foreground/85">
                      {dateRange}
                    </span>
                  </div>
                ) : null}
              </div>
            </div>

            {heroQuote ? (
              <blockquote className="mx-auto mt-2 max-w-2xl px-2 font-serif italic text-lg leading-relaxed text-foreground/85 whitespace-pre-line md:text-2xl">
                &ldquo;{heroQuote}&rdquo;
              </blockquote>
            ) : null}

            {/* Single Calm Primary CTA + Quiet Secondary Link */}
            <div className="mt-7 flex flex-col items-center gap-3 sm:flex-row sm:gap-4">
              <Button
                asChild
                size="lg"
                className="rounded-full bg-primary px-7 text-primary-foreground shadow-sm hover:bg-primary/90"
              >
                <Link href={`/contribute${siteQuery}`}>
                  <Heart className="mr-2 h-4 w-4" />
                  Share a Memory
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="ghost"
                className="rounded-full border border-gold/30 bg-card/70 px-6 text-primary hover:bg-secondary/60"
              >
                <Link href={`/gallery${siteQuery}`}>
                  <Camera className="mr-2 h-4 w-4" />
                  Explore Gallery
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <GoldFlourish variant="ornate" className="mx-auto max-w-md relative z-10" />

      {/* Recent Memories */}
      {recentMemories.length > 0 ? (
        <section className="relative z-10 py-10 md:py-14">
          <div className="container mx-auto px-4">
            <div className="mb-8 text-center">
              <h2 className="font-serif text-3xl font-medium text-primary md:text-4xl">
                Recent Memories
              </h2>
              <p className="mx-auto mt-1.5 max-w-2xl text-sm text-muted-foreground sm:text-base">
                Photos, videos, and messages shared by family and friends
              </p>
            </div>

            <AnimatedMemoryGrid
              initialMemories={recentMemories}
              allMemories={memoriesPool}
              flipMinSeconds={flipSettings.minSeconds}
              flipMaxSeconds={flipSettings.maxSeconds}
            />

            <div className="mt-9 flex flex-col flex-wrap items-center justify-center gap-3 sm:flex-row">
              {hasGalleryContent && (
                <Button asChild variant="outline" className="rounded-full border-gold/30">
                  <Link href={`/gallery${siteQuery}`}>
                    <Camera className="mr-2 h-4 w-4" />
                    View All Photographs
                  </Link>
                </Button>
              )}
              {hasMessagesContent && (
                <Button asChild variant="outline" className="rounded-full border-gold/30">
                  <Link href={`/messages${siteQuery}`}>
                    <MessageSquare className="mr-2 h-4 w-4" />
                    Read All Tributes
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </section>
      ) : (
        <section className="relative z-10 py-10 md:py-14">
          <div className="container mx-auto max-w-xl px-4 text-center">
            <div className="rounded-2xl border border-gold/25 bg-card/85 p-8 shadow-2xs">
              <h2 className="font-serif text-2xl font-medium text-primary">
                Start gathering memories of {firstName}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Invite family and friends to add a photo, a story, or a short note whenever they&apos;re ready.
              </p>
              <Button
                asChild
                className="mt-5 rounded-full bg-primary px-6 hover:bg-primary/90"
              >
                <Link href={`/contribute${siteQuery}`}>
                  <Heart className="mr-2 h-4 w-4" />
                  Share the First Memory
                </Link>
              </Button>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
