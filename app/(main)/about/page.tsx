import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { GoldFlourish } from "@/components/gold-flourish"
import { HydrangeaCorner } from "@/components/hydrangea-decoration"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import { formatMemorialDateRange, getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { resolveMemorialPageMetadata } from "@/lib/seo/memorial-metadata"
import { Heart, Camera, Clock, ExternalLink, UserRound } from "lucide-react"

type AboutPageProps = {
  searchParams?:
    | Promise<Record<string, string | string[] | undefined>>
    | Record<string, string | string[] | undefined>
}

export async function generateMetadata({ searchParams }: AboutPageProps): Promise<Metadata> {
  return resolveMemorialPageMetadata("/about", searchParams)
}

function splitParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0)
}

export default async function AboutPage({ searchParams }: AboutPageProps) {
  const siteContext = await resolveCurrentSite(searchParams)
  const siteQuery = siteContext.site ? `?site=${encodeURIComponent(siteContext.site.slug)}` : ""

  if (!siteContext.site) {
    return (
      <div className="py-8 md:py-12">
        <div className="container mx-auto max-w-4xl px-4 space-y-6">
          <div className="text-center">
            <h1 className="text-3xl md:text-4xl font-semibold text-primary mb-2">About OurEchoes.org</h1>
            <p className="text-muted-foreground">
              A free, respectful platform for creating memorial sites and sharing memories.
            </p>
          </div>
          <Card className="border-gold/20">
            <CardContent className="space-y-3 p-6 text-muted-foreground">
              <p>
                OurEchoes.org helps families create memorial spaces with template-first setup, site-level administration,
                and dignity-first support options.
              </p>
              <p>
                Start with a template, invite contributors, and preserve stories, photos, and milestones in one place.
              </p>
            </CardContent>
          </Card>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button asChild size="lg" className="bg-primary hover:bg-primary/90">
              <Link href="/create">
                <Heart className="w-5 h-5 mr-2" />
                Create Memorial
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <a
                href="https://peter.tudhopenelson.com"
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink className="w-5 h-5 mr-2" />
                See an example
              </a>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/our-story">
                <Clock className="w-5 h-5 mr-2" />
                Read Our Story
              </Link>
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const basics = await getMemorialBasics(siteContext.site.id)
  const personName = basics.memorialName ?? siteContext.site.name
  const firstName = (personName ?? "").trim().split(/\s+/)[0] || "them"
  const LEGACY_HERO_PLACEHOLDERS = new Set([
    "/memorial-hero-placeholder.svg",
    "/peter-nelson-hero.png",
  ])
  const rawHeroUrl = (basics.heroImageUrl ?? "").trim()
  const heroImageUrl =
    rawHeroUrl && !LEGACY_HERO_PLACEHOLDERS.has(rawHeroUrl) ? rawHeroUrl : null
  const rawAboutUrl = (basics.aboutImageUrl ?? "").trim()
  const portraitUrl =
    (rawAboutUrl && !LEGACY_HERO_PLACEHOLDERS.has(rawAboutUrl) ? rawAboutUrl : null)
    ?? heroImageUrl

  const dateRange = formatMemorialDateRange(basics)
  const aboutIntro = basics.aboutIntro
  const aboutBody = basics.aboutBody
  const aboutPoemTitle = basics.aboutPoemTitle
  const aboutPoemBody = basics.aboutPoemBody
  const aboutPoemAttribution = basics.aboutPoemAttribution
    ? basics.aboutPoemAttribution.replace(/^[—–-]\s*/, "").trim()
    : null
  const aboutFamilyNote = basics.aboutFamilyNote
  const aboutServiceDetails = basics.aboutServiceDetails
  const subtitle = basics.aboutSummary?.trim() || "Stories, dates, and family details"
  const bodyParagraphs = aboutBody ? splitParagraphs(aboutBody) : []
  const poemStanzas = aboutPoemBody ? splitParagraphs(aboutPoemBody) : []
  const familyParagraphs = aboutFamilyNote ? splitParagraphs(aboutFamilyNote) : []

  return (
    <div className="py-8 md:py-12">
      <div className="container mx-auto px-4">
        <div className="text-center mb-12">
          <h1 className="text-3xl md:text-4xl font-semibold text-primary mb-2">
            About {firstName}
          </h1>
          <p className="text-muted-foreground">{subtitle}</p>
        </div>

        <div className="max-w-4xl mx-auto">
          <div className="flex flex-col md:flex-row gap-8 mb-12 items-center">
            <div className="relative">
              <div className="w-64 h-64 md:w-80 md:h-80 rounded-lg overflow-hidden border-4 border-gold/30 shadow-xl bg-secondary/40">
                {portraitUrl ? (
                  <Image
                    src={portraitUrl}
                    alt={personName}
                    width={320}
                    height={320}
                    className="object-cover w-full h-full"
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
              {portraitUrl ? (
                <HydrangeaCorner position="bottom-right" className="opacity-50" />
              ) : null}
            </div>

            <div className="flex-1 text-center md:text-left">
              <h2 className="text-2xl md:text-3xl font-semibold text-primary mb-2">
                {personName}
              </h2>
              {dateRange ? (
                <p className="text-lg text-muted-foreground mb-4">{dateRange}</p>
              ) : null}
              <GoldFlourish variant="ornate" className="max-w-xs mx-auto md:mx-0" />
              {aboutIntro ? (
                <p className="text-muted-foreground mt-4 leading-relaxed whitespace-pre-line">
                  {aboutIntro}
                </p>
              ) : null}
            </div>
          </div>

          {bodyParagraphs.length > 0 ? (
            <div className="mb-12 max-w-3xl mx-auto space-y-4 text-muted-foreground leading-relaxed">
              {bodyParagraphs.map((para, idx) => (
                <p key={idx} className="whitespace-pre-line">
                  {para}
                </p>
              ))}
            </div>
          ) : null}

          {poemStanzas.length > 0 ? (
            <Card className="border-gold/20 mb-12 relative overflow-hidden">
              <HydrangeaCorner position="bottom-left" className="opacity-30" />
              <HydrangeaCorner position="bottom-right" className="opacity-30" />
              <CardContent className="p-8 md:p-12">
                {aboutPoemTitle ? (
                  <h3 className="font-serif text-xl md:text-2xl font-semibold text-primary text-center mb-6">
                    {aboutPoemTitle}
                  </h3>
                ) : null}
                <div className="font-serif prose prose-lg max-w-2xl mx-auto text-center text-muted-foreground italic space-y-4">
                  {poemStanzas.map((stanza, idx) => (
                    <p key={idx} className="whitespace-pre-line">
                      {stanza}
                    </p>
                  ))}
                  {aboutPoemAttribution ? (
                    <p className="mt-6 text-sm not-italic text-muted-foreground/70">
                      — {aboutPoemAttribution}
                    </p>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ) : null}

          {familyParagraphs.length > 0 ? (
            <div className="mb-12">
              <h3 className="text-xl md:text-2xl font-semibold text-primary text-center mb-6">
                Beloved Family
              </h3>
              <GoldFlourish className="max-w-xs mx-auto mb-6" />
              <div className="max-w-2xl mx-auto text-center text-muted-foreground space-y-4">
                {familyParagraphs.map((para, idx) => (
                  <p
                    key={idx}
                    className={
                      idx === 0
                        ? "text-lg whitespace-pre-line"
                        : "text-muted-foreground/80 whitespace-pre-line"
                    }
                  >
                    {para}
                  </p>
                ))}
              </div>
            </div>
          ) : null}

          {aboutServiceDetails ? (
            <Card className="border-gold/20 mb-12 bg-secondary/30">
              <CardContent className="p-8 text-center">
                <h3 className="text-xl font-semibold text-primary mb-4">
                  Celebration of Life
                </h3>
                <p className="text-muted-foreground whitespace-pre-line">
                  {aboutServiceDetails}
                </p>
              </CardContent>
            </Card>
          ) : null}

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button asChild size="lg" className="bg-primary hover:bg-primary/90">
              <Link href={`/contribute${siteQuery}`}>
                <Heart className="w-5 h-5 mr-2" />
                Share a Memory
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href={`/gallery${siteQuery}`}>
                <Camera className="w-5 h-5 mr-2" />
                View Gallery
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href={`/timeline${siteQuery}`}>
                <Clock className="w-5 h-5 mr-2" />
                Life Timeline
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
