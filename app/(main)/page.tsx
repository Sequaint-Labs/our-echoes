import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { createClient } from "@/lib/supabase/server"
import { Button } from "@/components/ui/button"
import { CtaLink } from "@/components/analytics/cta-link"
import { GoldFlourish } from "@/components/gold-flourish"
import { HydrangeaDecoration } from "@/components/hydrangea-decoration"
import { AnimatedMemoryGrid } from "@/components/home/animated-memory-grid"
import { Camera, MessageSquare, Clock, Heart, Users, UserRound, ExternalLink } from "lucide-react"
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
): MemoryFeedItem[] {
  const items: MemoryFeedItem[] = []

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
      href: `/gallery?item=${m.id}`,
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
      href: `/messages#${msg.id}`,
    })
  }

  items.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
  return items
}

function splitMemoriesPool(items: MemoryFeedItem[]): { initial: MemoryFeedItem[], pool: MemoryFeedItem[] } {
  return {
    initial: items.slice(0, RECENT_MEMORIES_MAX),
    pool: items.slice(0, RECENT_MEMORIES_POOL),
  }
}

async function getFlipSettings(siteId: string | null): Promise<{ minSeconds: number; maxSeconds: number }> {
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
    minSeconds: parseFloat(settings.memory_flip_min_seconds) || 3,
    maxSeconds: parseFloat(settings.memory_flip_max_seconds) || 6,
  }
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
  const siteContext = await resolveCurrentSite(searchParams)
  if (!siteContext.site) {
    return (
      <div className="relative flex min-h-[calc(100vh-24rem)] items-center justify-center">
        <HydrangeaDecoration />
        <section className="relative w-full overflow-hidden py-6 md:py-8">
          <div className="container mx-auto px-4">
            <div className="mx-auto max-w-4xl text-center">
              <h1 className="text-3xl font-semibold text-primary md:text-5xl">
                Create a memorial site in minutes
              </h1>
              <p className="mx-auto mt-3 max-w-2xl text-muted-foreground">
                Start from the platform template, personalize it for your loved one, and share memories with family and friends.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <Button asChild size="lg" className="bg-primary hover:bg-primary/90">
                  <CtaLink
                    href="/create"
                    event="start_create_memorial"
                    eventProperties={{ source: "home_hero" }}
                  >
                    <Heart className="mr-2 h-5 w-5" />
                    Create Memorial
                  </CtaLink>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <a
                    href="https://peter.tudhopenelson.com"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink className="mr-2 h-5 w-5" />
                    See an example
                  </a>
                </Button>
              </div>
            </div>
          </div>
        </section>
      </div>
    )
  }

  const siteId = siteContext.site.id
  const siteQuery = `?site=${siteContext.site.slug}`
  const [mediaRows, messageRows, flipSettings, basics] = await Promise.all([
    getRecentMediaForFeed(siteId),
    getRecentMessagesForFeed(siteId),
    getFlipSettings(siteId),
    getMemorialBasics(siteId),
  ])
  const personName = basics.memorialName ?? siteContext.site.name
  const LEGACY_HERO_PLACEHOLDERS = new Set([
    "/memorial-hero-placeholder.svg",
    "/peter-nelson-hero.png",
  ])
  const rawHeroUrl = (basics.heroImageUrl ?? "").trim()
  const heroImageUrl =
    rawHeroUrl && !LEGACY_HERO_PLACEHOLDERS.has(rawHeroUrl) ? rawHeroUrl : null
  const dateRange = formatMemorialDateRange(basics)
  const firstName = (personName ?? "").trim().split(/\s+/)[0] || "them"
  const heroQuote = basics.heroQuote
  const allMemories = buildRecentMemoriesFeed(mediaRows, messageRows)
  const { initial: recentMemories, pool: memoriesPool } = splitMemoriesPool(allMemories)
  const hasGalleryContent = mediaRows.length > 0
  const hasMessagesContent = messageRows.length > 0

  return (
    <div className="relative">
      <HydrangeaDecoration />

      {/* Hero Section */}
      <section className="relative py-12 md:py-10 pb-5 overflow-hidden border-b-0">
        <div className="container mx-auto px-4">
          <div className="flex flex-col items-center text-center max-w-4xl mx-auto">
            {/* Title — subtitle (light, smaller); name is the sole h1 for a11y */}
            <p className="text-2xl md:text-4xl lg:text-5xl font-sans font-light text-primary/80 mb-2 text-balance">
              Celebrating the Life of
            </p>
            <h1 className="text-3xl md:text-5xl lg:text-6xl font-sans font-bold text-primary mb-0 text-balance">
              {personName}
            </h1>

            {/* Portrait: inner block keeps badge overlapping oval; outer wrapper adds space only above/below the cluster */}
            <div className="flex w-full flex-col items-center pt-[40px] pb-[40px]">
              <div className="relative">
                <div
                  className="w-56 h-72 md:w-72 md:h-96 overflow-hidden border-4 border-gold/30 shadow-xl bg-secondary/40"
                  style={{ borderRadius: "50% / 40%" }}
                >
                  {heroImageUrl ? (
                    <Image
                      src={heroImageUrl}
                      alt={personName}
                      width={728}
                      height={911}
                      className="object-cover object-center h-full w-full py-0"
                      priority
                      unoptimized
                    />
                  ) : (
                    <div
                      className="flex h-full w-full items-center justify-center"
                      role="img"
                      aria-label={`No portrait uploaded yet for ${personName}`}
                    >
                      <UserRound
                        className="w-32 h-32 md:w-40 md:h-40 text-gold/50"
                        strokeWidth={1.25}
                        aria-hidden="true"
                      />
                    </div>
                  )}
                </div>
                {dateRange ? (
                  <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 bg-background px-6 py-1.5 rounded-full border border-gold/30 shadow-md">
                    <span className="text-sm font-medium text-muted-foreground whitespace-nowrap">
                      {dateRange}
                    </span>
                  </div>
                ) : null}
              </div>
            </div>

            {/* CTA — below portrait */}
            <div className="flex flex-col gap-4 justify-center mb-8">
              <Button asChild size="lg" className="bg-primary hover:bg-primary/90">
                <Link href={`/contribute${siteQuery}`}>
                  <Heart className="w-5 h-5 mr-2" />
                  Share a Memory
                </Link>
              </Button>
              <div className="flex flex-row gap-4 justify-center">
                <Button asChild size="lg" variant="outline">
                  <Link href={`/gallery${siteQuery}`}>
                    <Camera className="w-5 h-5 mr-2" />
                    View Gallery
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <Link href={`/messages${siteQuery}`}>
                    <MessageSquare className="w-5 h-5 mr-2" />
                    View Messages
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <GoldFlourish />

      {heroQuote ? (
      <section aria-label="Memorial quote">
        <div
          className="relative bg-secondary/50 py-8 before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-gold before:to-transparent after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-gradient-to-r after:from-transparent after:via-gold after:to-transparent"
        >
          <div className="container mx-auto px-4">
            <div className="flex flex-col items-center text-center">
              <blockquote className="max-w-2xl text-lg md:text-xl italic text-muted-foreground px-4 mb-6 whitespace-pre-line">
                &ldquo;{heroQuote}&rdquo;
              </blockquote>

              <div className="flex flex-row gap-3">
                <Button asChild variant="outline" size="sm" className="bg-background/80">
                  <Link href={`/timeline${siteQuery}`}>
                    <Clock className="w-4 h-4 mr-2" />
                    Life Timeline
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="bg-background/80">
                  <Link href={`/about${siteQuery}`}>
                    <Users className="w-4 h-4 mr-2" />
                    About {firstName}
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>
      ) : null}

      {/* Recent memories: up to 8 square cards, newest first (media + messages) */}
      {recentMemories.length > 0 && (
        <section className="py-6 md:py-10">
          <div className="container mx-auto px-4">
            <div className="text-center mb-8">
              <h2 className="text-2xl md:text-3xl font-semibold text-primary mb-2">
                Recent Memories
              </h2>
              <p className="text-muted-foreground max-w-2xl mx-auto">
                Latest photos, videos, and tributes from friends and family
              </p>
            </div>

            <AnimatedMemoryGrid 
              initialMemories={recentMemories} 
              allMemories={memoriesPool}
              flipMinSeconds={flipSettings.minSeconds}
              flipMaxSeconds={flipSettings.maxSeconds}
            />

            <div className="mt-8 flex flex-col flex-wrap items-center justify-center gap-4 sm:flex-row">
              {hasGalleryContent && (
                <Button asChild variant="outline">
                  <Link href={`/gallery${siteQuery}`}>
                    <Camera className="w-4 h-4 mr-2" />
                    View All Photos
                  </Link>
                </Button>
              )}
              {hasMessagesContent && (
                <Button asChild variant="outline">
                  <Link href={`/messages${siteQuery}`}>
                    <MessageSquare className="w-4 h-4 mr-2" />
                    Read All Messages
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </section>
      )}


    </div>
  )
}
