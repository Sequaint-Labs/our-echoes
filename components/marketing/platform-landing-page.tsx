"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Archive,
  ArrowRight,
  EyeOff,
  Heart,
  HeartHandshake,
  PlayCircle,
  QrCode,
  Settings,
  ShieldCheck,
  Smartphone,
  Users,
  ExternalLink,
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
import { GoldFlourish, LeafDivider } from "@/components/gold-flourish"
import { InteractiveMemorialPreview } from "@/components/marketing/interactive-memorial-preview"
import { OriginStoryModule } from "@/components/origin-story/origin-story-module"
import type { AccessibleMemorialItem } from "@/components/header-client"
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

const SERVICE_AND_GENERATION_FEATURES = [
  {
    icon: QrCode,
    title: "Printable Service QR Codes",
    description:
      "Download vector SVG and high-resolution PNG QR codes ready for printed orders of service, memory tables, and funeral programmes.",
  },
  {
    icon: PlayCircle,
    title: "Reception Slideshow Mode",
    description:
      "Open a serene full-screen slideshow on any television, projector, or laptop at the wake or Celebration of Life with configurable pacing.",
  },
  {
    icon: Smartphone,
    title: "Effortless Guest Uploads (No App Required)",
    description:
      "Relatives and friends scan or click the link in their phone browser to share stories, photographs, and videos — nothing to install.",
  },
  {
    icon: ShieldCheck,
    title: "Family Auto-Publish + Guest Moderation",
    description:
      "Mark close relatives as Family so their memories appear immediately, while wider guest submissions wait calmly for a Memorial Admin's approval.",
  },
]

const FAMILY_COMMITMENTS = [
  {
    icon: EyeOff,
    title: "Private Draft Until Ready",
    description:
      "Every new memorial starts unpublished. Take all the time you need to add a portrait, dates, and first memories before opening it to guests.",
  },
  {
    icon: Users,
    title: "Family-Only & Public Controls",
    description:
      "Every photograph, video, and written tribute can be shared with everyone or kept visible exclusively to signed-in family members.",
  },
  {
    icon: HeartHandshake,
    title: "Community-Supported (Zero Ads)",
    description:
      "Sustained purely by optional donations. You and your guests will never see flower upsells, banner adverts, pop-ups, or data brokers.",
  },
  {
    icon: Archive,
    title: "Full 1-Click ZIP Archive Anytime",
    description:
      "Your family owns every word and original photograph. Download a complete offline ZIP archive of all media and tributes whenever you wish.",
  },
]

const BEREAVEMENT_FAQS = [
  {
    q: "Is OurEchoes.org truly free forever, or is there a renewal fee later?",
    a: "Creating and keeping a memorial on OurEchoes.org is completely free, with no trial period, no annual renewal fee, and no paywall after the funeral. The platform is sustained by voluntary community contributions from families who choose to support our mission.",
  },
  {
    q: "Will guests ever see advertisements, flower-shop upsells, or pop-ups?",
    a: "Never. Memorial spaces should feel like a quiet library or family album, not a storefront. There are zero adverts, zero commercial tributes, and we never sell or share contributor email addresses.",
  },
  {
    q: "Do older relatives or funeral guests need to download an app to contribute?",
    a: "No app is ever required. Guests open your memorial's link (or scan the printed QR code at the service) right in Safari, Chrome, or any phone browser. New visitors are signed in smoothly with their name and email so the family knows who shared each memory.",
  },
  {
    q: "Can we prepare the memorial privately before sharing it with friends?",
    a: "Yes. Every memorial begins in private Draft Mode. Only Memorial Admins can view the site while you choose a portrait, adjust the colour palette, and add life milestones. Visitors see a polite 'being prepared' note until you press Publish.",
  },
  {
    q: "How do we protect the memorial from unreviewed or inappropriate posts?",
    a: "Submissions from Memorial Admins and trusted relatives marked as Family go live immediately. Submissions from other guests enter a calm moderation queue so a Memorial Admin can review and approve them first.",
  },
  {
    q: "What happens to our family's photographs and tributes years from now?",
    a: "Every photograph is stripped of private GPS home-location metadata on upload, stored at archival quality, and available to Memorial Admins at any time as a complete 1-click ZIP export containing every original media file and written tribute.",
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
      {/* 1. Returning-User Strip (when signed in with memorials) */}
      {userMemorials.length > 0 && (
        <section
          aria-label="Your Memorial Spaces"
          className="border-b border-gold/25 bg-secondary/45 py-4"
        >
          <div className="container mx-auto max-w-6xl px-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                  Your Memorial Spaces
                </span>
                <span className="text-xs text-muted-foreground">
                  &middot; Open directly in one click
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {userMemorials.map((m) => (
                  <div
                    key={m.slug}
                    className="inline-flex items-center gap-2 rounded-full border border-gold/30 bg-card px-3.5 py-1.5 text-xs shadow-2xs"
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
                        className="inline-flex items-center gap-1 border-l border-gold/25 pl-2 text-[11px] font-medium text-muted-foreground hover:text-primary"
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

      {/* 2. Empathetic Editorial Hero + Inline Name Intake */}
      <section className="relative overflow-hidden py-14 sm:py-20 md:py-24">
        <div className="container mx-auto max-w-4xl px-4 text-center">
          <p className="font-serif italic text-lg text-primary/75 sm:text-xl">
            Dignified family memorials, kept free forever
          </p>
          <h1 className="mx-auto mt-2 max-w-3xl font-serif text-4xl font-medium leading-[1.12] tracking-tight text-primary sm:text-5xl md:text-6xl text-balance">
            A quiet, lasting place to gather every memory of someone you love.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg text-balance">
            Free forever. No adverts, no pop-ups, and no selling family data — just a dignified home for photos, tributes, and a life well lived.
          </p>

          {/* Inline Hero Intake Card */}
          <div className="mx-auto mt-9 max-w-xl rounded-2xl border border-gold/30 bg-card p-5 text-left shadow-sm sm:p-6">
            <form onSubmit={handleHeroIntakeSubmit} className="space-y-3">
              <Label
                htmlFor="hero-person-name"
                className="block font-serif text-lg font-medium text-primary"
              >
                Who are we remembering?
              </Label>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <Input
                  id="hero-person-name"
                  name="personName"
                  type="text"
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  placeholder="Their full name (e.g., Peter Nelson)"
                  className="h-11 flex-1 border-gold/30 bg-background text-base"
                />
                <Button
                  type="submit"
                  size="lg"
                  className="h-11 shrink-0 bg-primary px-6 text-primary-foreground hover:bg-primary/90"
                >
                  Begin Memorial
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Starts in private draft mode &middot; Takes two minutes &middot; Publish only when you feel ready.
              </p>
            </form>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm">
            <a
              href="#example"
              className="inline-flex items-center gap-1.5 font-medium text-primary underline decoration-gold/60 underline-offset-4 hover:text-primary/80"
            >
              Explore interactive example
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
            <Link
              href="/for-services"
              className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-primary transition-colors"
            >
              <QrCode className="h-3.5 w-3.5 text-primary/75" />
              Planning a Celebration of Life service?
            </Link>
          </div>
        </div>
      </section>

      <GoldFlourish variant="ornate" className="mx-auto max-w-md" />

      {/* 3. Interactive Multi-Palette Memorial Showcase (#example) */}
      <section id="example" className="scroll-mt-20 py-14 md:py-20">
        <div className="container mx-auto max-w-6xl px-4">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Interactive Showcase
            </p>
            <h2 className="mt-2 font-serif text-3xl font-medium tracking-tight text-primary sm:text-4xl">
              Crafted like an heirloom family book, tailored to their spirit
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
              Every memorial receives its own dedicated <span className="font-mono text-xs text-foreground">name.OurEchoes.org</span> address, five curated colour palettes, natural-aspect archival galleries, and literary tribute cards.
            </p>
          </div>

          <InteractiveMemorialPreview />
        </div>
      </section>

      {/* 4. Built for Both Celebration-of-Life Services & Generations (#how-it-works) */}
      <section
        id="how-it-works"
        className="scroll-mt-20 border-y border-gold/20 bg-secondary/30 py-16 md:py-22"
      >
        <div className="container mx-auto max-w-6xl px-4">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              How It Works
            </p>
            <h2 className="mt-2 font-serif text-3xl font-medium tracking-tight text-primary sm:text-4xl">
              Built for both Celebration-of-Life services and the generations after
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
              Whether the service is this weekend or you are gathering decades of family history years later, everything works calmly out of the box.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {SERVICE_AND_GENERATION_FEATURES.map((feature) => {
              const Icon = feature.icon
              return (
                <div
                  key={feature.title}
                  className="flex flex-col rounded-2xl border border-gold/25 bg-card p-6 shadow-2xs"
                >
                  <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl border border-gold/30 bg-secondary/60 text-primary">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-serif text-xl font-medium leading-snug text-primary">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {feature.description}
                  </p>
                </div>
              )
            })}
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-4 rounded-2xl border border-gold/25 bg-card px-6 py-5 sm:flex-row sm:px-8">
            <div>
              <p className="font-serif text-xl font-medium text-primary">
                Organising a Celebration of Life, wake, or memorial service?
              </p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                See how families prepare in 5 minutes, print order-of-service QR cards, and run a live reception slideshow.
              </p>
            </div>
            <Button asChild variant="outline" className="shrink-0 border-gold/35">
              <Link href="/for-services">
                Service Organiser Guide
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* 5. Founder's Note (OriginStoryModule) */}
      <section className="py-16 md:py-20">
        <div className="container mx-auto max-w-4xl px-4">
          <OriginStoryModule content={originStory} />
        </div>
      </section>

      <LeafDivider className="py-0" />

      {/* 6. Four Explicit Family Commitments */}
      <section className="py-16 md:py-20">
        <div className="container mx-auto max-w-5xl px-4">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Our Commitments to Every Family
            </p>
            <h2 className="mt-2 font-serif text-3xl font-medium tracking-tight text-primary sm:text-4xl">
              Designed around privacy, permanence, and peace of mind
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {FAMILY_COMMITMENTS.map((item) => {
              const Icon = item.icon
              return (
                <div
                  key={item.title}
                  className="flex gap-4 rounded-2xl border border-gold/20 bg-card p-6 shadow-2xs"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-gold/30 bg-secondary/60 text-primary">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="font-serif text-xl font-medium text-primary">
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

      {/* 7. Bereavement Reassurance FAQ + Calm Closing CTA */}
      <section className="border-t border-gold/20 bg-secondary/25 py-16 md:py-22">
        <div className="container mx-auto max-w-3xl px-4">
          <div className="mb-10 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Common Questions
            </p>
            <h2 className="mt-2 font-serif text-3xl font-medium tracking-tight text-primary sm:text-4xl">
              Clear, honest answers when you have enough on your mind
            </h2>
          </div>

          <div className="rounded-2xl border border-gold/25 bg-card px-6 py-2 shadow-2xs">
            <Accordion type="single" collapsible className="w-full">
              {BEREAVEMENT_FAQS.map((faq, index) => (
                <AccordionItem
                  key={index}
                  value={`faq-${index}`}
                  className="border-gold/20"
                >
                  <AccordionTrigger className="py-5 font-serif text-lg font-medium text-primary hover:no-underline hover:text-primary/80">
                    {faq.q}
                  </AccordionTrigger>
                  <AccordionContent className="pb-5 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
                    {faq.a}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>

          <div className="mt-14 rounded-2xl border border-gold/30 bg-card p-8 text-center shadow-xs sm:p-10">
            <h2 className="font-serif text-3xl font-medium text-primary sm:text-4xl">
              Begin whenever you feel ready
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Start in private draft mode with just their name. Invite family when the moment feels right, and keep their stories safe in one calm home.
            </p>
            <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button
                asChild
                size="lg"
                className="bg-primary px-7 text-primary-foreground hover:bg-primary/90"
                onClick={() =>
                  trackCta("start_create_memorial", { source: "home_closing_cta" })
                }
              >
                <Link href="/create">
                  <Heart className="mr-2 h-4 w-4" />
                  Create a Memorial
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="border-gold/35">
                <Link href="/for-services">
                  For Celebration of Life Services
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
