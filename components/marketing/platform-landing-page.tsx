"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Archive,
  ArrowRight,
  EyeOff,
  ExternalLink,
  Heart,
  HeartHandshake,
  QrCode,
  Settings,
  Users,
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
import {
  ArchiveAlbumVignette,
  FounderBandMotif,
  ServiceCardVignette,
  SlideshowVignette,
} from "@/components/marketing/homepage-graphics"
import { InteractiveMemorialPreview } from "@/components/marketing/interactive-memorial-preview"
import { OriginStoryModule } from "@/components/origin-story/origin-story-module"
import type { AccessibleMemorialItem } from "@/components/header-client"
import { shouldRenderOriginSurface } from "@/lib/origin-story/visibility.mjs"
import type { OriginStoryContent } from "@/lib/platform-settings/origin-story"
import { trackCta } from "@/lib/analytics/cta-tracking"

type PlatformLandingPageProps = {
  originStory: OriginStoryContent
  userMemorials?: AccessibleMemorialItem[]
}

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

const SERVICE_WORKFLOW_STEPS = [
  {
    Vignette: ServiceCardVignette,
    title: "Print a QR code for the program",
    description:
      "Download SVG or high-resolution PNG QR codes ready to drop into an order of service or set on a table.",
  },
  {
    Vignette: SlideshowVignette,
    title: "Show photos at the reception",
    description:
      "Run a full-screen slideshow from a laptop or TV while guests add photos and stories from their phones — no app required.",
  },
  {
    Vignette: ArchiveAlbumVignette,
    title: "Keep an organized family archive",
    description:
      "Close relatives can post immediately, while submissions from other guests wait in a review queue before going live.",
  },
]

const FAMILY_COMMITMENTS = [
  {
    icon: EyeOff,
    title: "Private until you publish",
    description:
      "Every memorial starts as a draft. Add a portrait, dates, and early photos at your own pace before sharing the link.",
  },
  {
    icon: Users,
    title: "Public or family-only posts",
    description:
      "Mark personal photos or notes for signed-in family members only, while keeping the rest open to friends and colleagues.",
  },
  {
    icon: HeartHandshake,
    title: "No ads, no upsells",
    description:
      "Funded by optional donations. Guests never see flower banners, pop-ups, or emails from third parties.",
  },
  {
    icon: Archive,
    title: "Download everything anytime",
    description:
      "Export a ZIP file with every original photo, video, and written message whenever you want an offline backup.",
  },
]

const BEREAVEMENT_FAQS = [
  {
    q: "Is it free to create and keep a memorial?",
    a: "Yes. There is no trial window, renewal fee, or storage paywall later on. OurEchoes.org is funded by optional donations from families and visitors.",
  },
  {
    q: "Do guests need to install an app to add photos or messages?",
    a: "No. Anyone can open your memorial link or scan the printed QR code in Safari or Chrome and sign in quickly with their name and email.",
  },
  {
    q: "Can we control what appears on the page?",
    a: "Yes. Family members you invite can publish right away, while posts from other guests wait for an admin to approve them first.",
  },
  {
    q: "Can we set up the site privately before the funeral?",
    a: "Every new memorial starts in draft mode. Visitors see a placeholder notice until you choose to publish.",
  },
  {
    q: "How are photos handled for privacy and long-term backups?",
    a: "Location metadata (EXIF GPS) is stripped from phone photos on upload. Admins can also download a complete ZIP archive of all photos, videos, and messages at any time.",
  },
]

export function PlatformLandingPage({
  originStory,
  userMemorials = [],
}: PlatformLandingPageProps) {
  const router = useRouter()
  const [personName, setPersonName] = useState("")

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

  return (
    <div className="relative">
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

      {/* 1. Hero + Inline Intake (Porcelain canvas with subtle botanical edge wash) */}
      <section className="relative overflow-hidden bg-background py-14 sm:py-20 md:py-24">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-70"
          style={{
            backgroundImage: "url('/images/homepage/hero-botanical-wash.jpg')",
            maskImage: "linear-gradient(to bottom, black 75%, transparent 100%)",
            WebkitMaskImage: "linear-gradient(to bottom, black 75%, transparent 100%)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(250,251,249,0.92)_0%,rgba(250,251,249,0.55)_58%,transparent_100%)]"
        />

        <div className="container relative z-10 mx-auto max-w-4xl px-4 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary/80">
            Free memorial websites for families
          </p>
          <h1 className="mx-auto mt-3 max-w-3xl font-serif text-4xl font-medium leading-[1.12] tracking-tight text-foreground sm:text-5xl md:text-6xl text-balance">
            One place for the photos and stories people want to share.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg text-balance">
            Set up a private page in a few minutes, invite relatives when you&apos;re ready, and keep everything together long after the service.
          </p>

          <div className="mx-auto mt-9 max-w-xl rounded-2xl border border-border bg-card p-5 text-left shadow-sm sm:p-6">
            <form onSubmit={handleHeroIntakeSubmit} className="space-y-3">
              <Label
                htmlFor="hero-person-name"
                className="block font-serif text-lg font-medium text-foreground"
              >
                Who are you remembering?
              </Label>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <Input
                  id="hero-person-name"
                  name="personName"
                  type="text"
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  placeholder="Full name (for example, Peter Nelson)"
                  className="h-11 flex-1 border-input bg-background text-base"
                />
                <Button
                  type="submit"
                  size="lg"
                  className="h-11 shrink-0 rounded-lg bg-primary px-6 text-primary-foreground hover:bg-primary/90"
                >
                  Start a memorial
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Begins as a private draft. Nothing is public until you choose to publish.
              </p>
            </form>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm">
            <a
              href="#example"
              className="inline-flex items-center gap-1.5 font-medium text-primary underline decoration-primary/40 underline-offset-4 hover:text-primary/80"
            >
              See an example
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
            <Link
              href="/for-services"
              className="inline-flex items-center gap-1.5 text-muted-foreground transition-colors hover:text-primary"
            >
              <QrCode className="h-3.5 w-3.5 text-primary/75" />
              Planning a memorial service?
            </Link>
          </div>
        </div>
      </section>

      {/* 2. Interactive Example (Soft sage mist band) */}
      <section
        id="example"
        className="scroll-mt-20 border-y border-border bg-secondary/75 py-16 md:py-20"
      >
        <div className="container mx-auto max-w-6xl px-4">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Example memorial
            </p>
            <h2 className="mt-2 font-serif text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
              Simple to browse, easy to make your own
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
              Every memorial gets its own web address (<span className="font-mono text-xs text-foreground">name.OurEchoes.org</span>), five color themes, and pages for photos, written messages, and life milestones.
            </p>
          </div>

          <InteractiveMemorialPreview />
        </div>
      </section>

      {/* 3. How It Works (Crisp white band with custom editorial SVG vignettes) */}
      <section id="how-it-works" className="scroll-mt-20 bg-card py-16 md:py-22">
        <div className="container mx-auto max-w-6xl px-4">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              How it works
            </p>
            <h2 className="mt-2 font-serif text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
              Useful for the service, and still here years later
            </h2>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {SERVICE_WORKFLOW_STEPS.map(({ Vignette, title, description }) => (
              <div
                key={title}
                className="flex flex-col rounded-2xl border border-border bg-background/60 p-6"
              >
                <div className="mb-5 overflow-hidden rounded-xl border border-border/60">
                  <Vignette />
                </div>
                <h3 className="font-serif text-xl font-medium leading-snug text-foreground">
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {description}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-4 rounded-2xl border border-border bg-secondary/45 px-6 py-5 sm:flex-row sm:px-8">
            <div>
              <p className="font-serif text-xl font-medium text-foreground">
                Organizing a service or celebration of life?
              </p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Read a short checklist covering printed QR cards, reception slideshows, and day-of tips.
              </p>
            </div>
            <Button asChild variant="outline" className="shrink-0 bg-card">
              <Link href="/for-services">
                Read the service guide
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* 4. Founder's Note (Deep botanical slate contrast band) */}
      {shouldRenderOriginSurface(originStory.homeVisibility) ? (
        <section className="relative overflow-hidden bg-[#1E3A37] py-16 text-[#F4F7F5] md:py-22">
          <FounderBandMotif className="absolute -bottom-6 right-0 h-56 w-64" />
          <div className="container relative z-10 mx-auto max-w-4xl px-4">
            <OriginStoryModule content={originStory} variant="dark" />
          </div>
        </section>
      ) : null}

      {/* 5. What You Can Expect (Clean porcelain canvas) */}
      <section className="bg-background py-16 md:py-20">
        <div className="container mx-auto max-w-5xl px-4">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              How OurEchoes is run
            </p>
            <h2 className="mt-2 font-serif text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
              Built to stay simple and yours
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {FAMILY_COMMITMENTS.map((item) => {
              const Icon = item.icon
              return (
                <div
                  key={item.title}
                  className="flex gap-4 rounded-2xl border border-border bg-card p-6 shadow-2xs"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-secondary text-primary">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="font-serif text-xl font-medium text-foreground">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                      {item.description}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* 6. FAQ + Closing CTA */}
      <section className="border-t border-border bg-secondary/55 py-16 md:py-20">
        <div className="container mx-auto max-w-3xl px-4">
          <div className="mb-10 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              FAQ
            </p>
            <h2 className="mt-2 font-serif text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
              Common questions
            </h2>
          </div>

          <div className="rounded-2xl border border-border bg-card px-6 py-2 shadow-2xs">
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
          </div>

          <div className="mt-14 rounded-2xl border border-border bg-card p-8 text-center shadow-xs sm:p-10">
            <h2 className="font-serif text-3xl font-medium text-foreground sm:text-4xl">
              Start whenever you&apos;re ready
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Enter a name to open a private draft, or save your place and come back later.
            </p>
            <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button
                asChild
                size="lg"
                className="rounded-full bg-primary px-7 text-primary-foreground hover:bg-primary/90"
                onClick={() =>
                  trackCta("start_create_memorial", { source: "home_closing_cta" })
                }
              >
                <Link href="/create">
                  <Heart className="mr-2 h-4 w-4" />
                  Start a memorial
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="rounded-full">
                <Link href="/for-services">
                  Service guide
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
