import Link from "next/link"
import {
  ArrowRight,
  CheckCircle2,
  EyeOff,
  Heart,
  PlayCircle,
  Printer,
  QrCode,
  ShieldCheck,
  Smartphone,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { BotanicalRuleDivider } from "@/components/marketing/homepage-graphics"
import { EditorialReveal } from "@/components/motion/editorial-reveal"
import { EchoesMark } from "@/components/branding/echoes-mark"
import { generateQrSvg } from "@/lib/qr/qr-svg.mjs"

export const metadata = {
  title: "For Memorial Services & Gatherings | OurEchoes.org",
  description:
    "Set up a private memorial before the service, print QR codes for programs and tables, show a reception slideshow, and gather photos from guests without an app.",
}

const TIMELINE_STEPS = [
  {
    step: "01",
    timing: "Before the service",
    icon: EyeOff,
    title: "Build the first pages privately",
    description:
      "Put down their name, choose a web address such as peter-nelson.OurEchoes.org, and upload an early portrait. Every memorial starts in draft mode so only your admins can see it until you are ready.",
  },
  {
    step: "02",
    timing: "For printing or cardstock",
    icon: Printer,
    title: "Put a QR code on the program",
    description:
      "Once you publish, Memorial Setup gives you a sharp SVG for print shops and a 1200px PNG for Word, Pages, or Canva. Place it on the back of the order of service or frame a card on the guestbook table.",
  },
  {
    step: "03",
    timing: "During the reception",
    icon: PlayCircle,
    title: "Show photographs while guests add theirs",
    description:
      "Run the photo album in full-screen slideshow mode on a venue TV or laptop. Meanwhile, anyone holding a phone can scan the program and leave a photo or written story in Safari or Chrome.",
  },
  {
    step: "04",
    timing: "In the weeks after",
    icon: ShieldCheck,
    title: "Keep late arrivals and save a full copy",
    description:
      "Relatives on your family invite link publish right away; posts from wider acquaintances wait in a short review queue. Later, download a single ZIP folder holding every original photo, video, and note.",
  },
]

export default function ForServicesPage() {
  const sampleQr = generateQrSvg("https://www.ourechoes.org", {
    ecc: "M",
    margin: 2,
  })

  return (
    <div className="py-12 md:py-20">
      {/* Hero */}
      <section className="container mx-auto max-w-5xl px-4">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary/80">
            Service organizer guide
          </p>
          <h1 className="mt-2 font-serif text-4xl font-medium leading-[1.12] tracking-tight text-foreground sm:text-5xl md:text-6xl text-balance">
            Give guests a place for the stories they remember on the drive home.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg text-balance">
            At a funeral or celebration of life, people talk about moments the immediate family has never heard. A small QR code on the back of the printed program lets them write those memories down that evening &mdash; straight from their phone browser, with no app to install.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button
              asChild
              size="lg"
              className="rounded-full bg-primary px-7 text-primary-foreground hover:bg-primary/90"
            >
              <Link href="/create">
                <Heart className="mr-2 h-4 w-4" />
                Start a private draft
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="group rounded-full"
            >
              <Link href="/#example">
                See an example memorial
                <ArrowRight className="ml-2 h-4 w-4 transition-transform duration-200 motion-safe:group-hover:translate-x-0.5" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <BotanicalRuleDivider className="my-10" />

      {/* Printed Order of Service Insert Preview */}
      <section className="container mx-auto max-w-5xl px-4">
        <EditorialReveal className="grid items-center gap-10 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-6">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Included free
            </p>
            <h2 className="font-serif text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
              Print-ready QR codes and ready-to-send invites
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              At a memorial or reception, people often remember a snapshot in a drawer at home or think of a story on the drive back. Putting a small QR card on the back of the program gives them a direct way to add it that evening or weeks later.
            </p>

            <ul className="space-y-3 pt-1 text-sm text-foreground/85">
              {[
                "Vector SVG for print shops plus a 1200px PNG that drops cleanly into Word, Pages, or Canva.",
                "Opens directly in iPhone and Android camera apps — no app to install and no ad banners.",
                "Includes editable invitation text ready to copy into WhatsApp groups, SMS, or email.",
                "Automatically removes EXIF GPS location data from uploaded phone photos.",
              ].map((point) => (
                <li key={point} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span className="leading-relaxed">{point}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-6">
            <div className="mx-auto max-w-sm rounded-2xl border border-border bg-card p-7 text-center shadow-[var(--oe-shadow-lift)] sm:p-9">
              <div className="mx-auto mb-3 flex justify-center">
                <EchoesMark size={22} plain className="text-primary/70" />
              </div>
              <p className="font-serif italic text-base text-muted-foreground">
                Share a memory of
              </p>
              <h3 className="mt-0.5 font-serif text-2xl font-medium text-foreground sm:text-3xl">
                Eleanor Margaret Vance
              </h3>
              <p className="mt-1 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                1944 &mdash; 2026
              </p>

              <BotanicalRuleDivider className="py-3" />

              <div className="mx-auto inline-block rounded-xl border border-border bg-white p-3 shadow-2xs">
                <svg
                  viewBox={`0 0 ${sampleQr.viewBoxSize} ${sampleQr.viewBoxSize}`}
                  className="h-36 w-36 text-foreground"
                  shapeRendering="crispEdges"
                  role="img"
                  aria-label="Sample printed memorial QR code"
                >
                  <rect width={sampleQr.viewBoxSize} height={sampleQr.viewBoxSize} fill="#ffffff" />
                  <path d={sampleQr.pathData} fill="#1E3A37" />
                </svg>
              </div>

              <p className="mx-auto mt-4 max-w-xs text-xs leading-relaxed text-muted-foreground">
                Scan with your phone camera to see photos from Eleanor&apos;s life or add a photo or story of your own.
              </p>
              <p className="mt-3 font-mono text-xs font-medium text-primary">
                eleanor-vance.OurEchoes.org
              </p>
            </div>
            <p className="mt-3 text-center text-xs text-muted-foreground">
              Sample printed program card (fictional example)
            </p>
          </div>
        </EditorialReveal>
      </section>

      {/* 4-Step Timeline */}
      <section className="mt-16 border-y border-border bg-secondary/65 py-16 md:py-20">
        <div className="container mx-auto max-w-5xl px-4">
          <EditorialReveal className="mx-auto mb-12 max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Step by step
            </p>
            <h2 className="mt-2 font-serif text-3xl font-medium tracking-tight text-foreground sm:text-4xl">
              How it fits around the service
            </h2>
          </EditorialReveal>

          <div className="grid gap-6 md:grid-cols-2">
            {TIMELINE_STEPS.map((item, idx) => {
              const Icon = item.icon
              return (
                <EditorialReveal key={item.step} delayMs={idx * 75}>
                <Card className="oe-interactive-card h-full border-border bg-card">
                  <CardContent className="space-y-3 p-6 sm:p-7">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-[0.14em] text-primary/80">
                        Step {item.step} &middot; {item.timing}
                      </span>
                      <div className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-secondary text-primary">
                        <Icon className="h-4 w-4" />
                      </div>
                    </div>
                    <h3 className="font-serif text-2xl font-medium text-foreground">
                      {item.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {item.description}
                    </p>
                  </CardContent>
                </Card>
                </EditorialReveal>
              )
            })}
          </div>
        </div>
      </section>

      {/* Practical Venue Tips */}
      <section className="container mx-auto max-w-4xl px-4 pt-16">
        <EditorialReveal variant="unveil" className="rounded-2xl border border-border bg-card p-7 sm:p-10">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            <QrCode className="h-4 w-4 text-primary" />
            <span>Day-of checklist</span>
          </div>
          <h2 className="mt-2 font-serif text-2xl font-medium text-foreground sm:text-3xl">
            Three things that help guests participate
          </h2>
          <div className="mt-6 grid gap-6 text-sm sm:grid-cols-3">
            <div className="space-y-1.5">
              <h3 className="flex items-center gap-1.5 font-medium text-foreground">
                <Printer className="h-4 w-4 text-primary" />
                Print at least 2.5 cm wide
              </h3>
              <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                Keeping the printed QR code at least 2.5 cm (1 inch) square makes it easy to scan even in dim chapel or reception lighting.
              </p>
            </div>
            <div className="space-y-1.5">
              <h3 className="flex items-center gap-1.5 font-medium text-foreground">
                <Smartphone className="h-4 w-4 text-primary" />
                Add a few photos early
              </h3>
              <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                Uploading 5 to 10 photos and one short note before the service gives guests context and makes them comfortable adding their own.
              </p>
            </div>
            <div className="space-y-1.5">
              <h3 className="flex items-center gap-1.5 font-medium text-foreground">
                <PlayCircle className="h-4 w-4 text-primary" />
                Test the screen connection
              </h3>
              <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                Open the memorial&apos;s photo gallery on a laptop plugged into the venue TV or projector and choose a 7- or 10-second slide interval.
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-col items-center justify-between gap-4 border-t border-border pt-6 sm:flex-row">
            <div>
              <p className="font-serif text-xl font-medium text-foreground">
                Ready to start setting up the page?
              </p>
              <p className="text-xs text-muted-foreground sm:text-sm">
                Begins as a private draft, with your printable QR kit ready as soon as you publish.
              </p>
            </div>
            <Button
              asChild
              size="lg"
              className="group shrink-0 rounded-full bg-primary px-7 text-primary-foreground hover:bg-primary/90"
            >
              <Link href="/create">
                Start a memorial
                <ArrowRight className="ml-2 h-4 w-4 transition-transform duration-200 motion-safe:group-hover:translate-x-0.5" />
              </Link>
            </Button>
          </div>
        </EditorialReveal>
      </section>
    </div>
  )
}
