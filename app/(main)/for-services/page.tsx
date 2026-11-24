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
import { GoldFlourish, LeafDivider } from "@/components/gold-flourish"
import { EchoesMark } from "@/components/branding/echoes-mark"
import { generateQrSvg } from "@/lib/qr/qr-svg.mjs"

export const metadata = {
  title: "For Celebration of Life & Memorial Services | OurEchoes.org",
  description:
    "Set up a private memorial in 5 minutes, print QR cards for orders of service and reception tables, display a live slideshow, and gather every guest's memories effortlessly.",
}

const TIMELINE_STEPS = [
  {
    step: "01",
    timing: "Before the service (5 minutes)",
    icon: EyeOff,
    title: "Begin privately in Draft Mode",
    description:
      "Enter your loved one's name, choose their subdomain (for example, peter-nelson.OurEchoes.org), upload a favourite portrait, and select one of five calm colour palettes. Nobody outside your admin circle can view the page until you publish.",
  },
  {
    step: "02",
    timing: "For the printer or home cardstock",
    icon: Printer,
    title: "Download your Printable Service QR Kit",
    description:
      "The moment you publish (or from your Memorial Setup page), open the Service QR Kit to download crisp vector SVG and high-resolution PNG QR codes — ready to drop into a printed Order of Service booklet or frame on a welcome table.",
  },
  {
    step: "03",
    timing: "During the wake or reception",
    icon: PlayCircle,
    title: "Display the Reception Slideshow & gather guest photos",
    description:
      "Connect a laptop or smart TV to the Gallery and press Start Reception Slideshow for a serene, full-screen presentation. Meanwhile, guests scan the QR code from their seats to upload stories and photographs right from their phone browser — zero apps to install.",
  },
  {
    step: "04",
    timing: "In the quiet weeks and years afterward",
    icon: ShieldCheck,
    title: "Calm moderation & a permanent family archive",
    description:
      "Close relatives marked as Family publish immediately, while wider guest uploads wait in a calm review queue so nothing appears unapproved. Months later, download a 1-click ZIP archive of every original photograph and tribute.",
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
          <p className="font-serif italic text-lg text-primary/75 sm:text-xl">
            For Celebration of Life &amp; Funeral Organisers
          </p>
          <h1 className="mt-2 font-serif text-4xl font-medium leading-[1.14] tracking-tight text-primary sm:text-5xl md:text-6xl text-balance">
            Every story told in the room deserves a lasting home afterward.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg text-balance">
            Set up in five quiet minutes before the service. Print a dignified QR code on the Order of Service, run a live slideshow at the reception, and let guests share photographs without downloading an app.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button
              asChild
              size="lg"
              className="rounded-full bg-primary px-7 text-primary-foreground hover:bg-primary/90"
            >
              <Link href="/create">
                <Heart className="mr-2 h-4 w-4" />
                Begin Memorial in Draft Mode
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="rounded-full border-gold/35"
            >
              <Link href="/#example">
                Preview Example Memorial
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <GoldFlourish variant="ornate" className="mx-auto my-12 max-w-md" />

      {/* Visual Mockup: Printed Order of Service Insert + Reception Table Card */}
      <section className="container mx-auto max-w-5xl px-4">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-6">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Included Free with Every Memorial
            </p>
            <h2 className="font-serif text-3xl font-medium tracking-tight text-primary sm:text-4xl">
              Print-shop ready QR cards &amp; WhatsApp invitations
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              At services and wakes, guests often mention a photograph tucked in an album at home or a story they did not have time to tell in person. Placing a quiet QR card on the back cover of the Order of Service gives them an effortless way to share it — that afternoon or weeks later.
            </p>

            <ul className="space-y-3 pt-1 text-sm text-foreground/85">
              {[
                "Generated 100% offline — crisp vector SVG for professional funeral printers plus high-res PNG for Word, Canva, or Pages.",
                "Works with every iPhone and Android camera out of the box — no app store, no QR redirect trackers, and zero adverts.",
                "Includes ready-to-copy wording for WhatsApp family groups, SMS, and email announcements.",
                "Automatic EXIF GPS stripping protects relatives' home addresses when uploading from phone camera rolls.",
              ].map((point) => (
                <li key={point} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span className="leading-relaxed">{point}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Sample Printable Service Card Preview */}
          <div className="lg:col-span-6">
            <div className="mx-auto max-w-sm rounded-2xl border border-gold/35 bg-card p-7 text-center shadow-md sm:p-9">
              <div className="mx-auto mb-3 flex justify-center">
                <EchoesMark size={22} plain className="text-primary/65" />
              </div>
              <p className="font-serif italic text-base text-primary/75">
                Share a Memory of
              </p>
              <h3 className="mt-0.5 font-serif text-2xl font-medium text-primary sm:text-3xl">
                Eleanor Margaret Vance
              </h3>
              <p className="mt-1 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                1944 &mdash; 2026
              </p>

              <GoldFlourish className="my-5" />

              <div className="mx-auto inline-block rounded-xl border border-gold/30 bg-white p-3 shadow-2xs">
                <svg
                  viewBox={`0 0 ${sampleQr.viewBoxSize} ${sampleQr.viewBoxSize}`}
                  className="h-36 w-36 text-foreground"
                  shapeRendering="crispEdges"
                  role="img"
                  aria-label="Sample printed memorial QR code"
                >
                  <rect width={sampleQr.viewBoxSize} height={sampleQr.viewBoxSize} fill="#ffffff" />
                  <path d={sampleQr.pathData} fill="#3b2a1d" />
                </svg>
              </div>

              <p className="mx-auto mt-4 max-w-xs text-xs leading-relaxed text-muted-foreground">
                Point your phone camera here to view photographs from Eleanor&apos;s life or share a favourite story and photo of your own.
              </p>
              <p className="mt-3 font-mono text-xs font-medium text-primary">
                eleanor-vance.OurEchoes.org
              </p>
            </div>
            <p className="mt-3 text-center text-xs text-muted-foreground">
              Sample reception table / Order of Service back-cover card
            </p>
          </div>
        </div>
      </section>

      {/* 4-Step Service Timeline */}
      <section className="mt-16 border-y border-gold/20 bg-secondary/30 py-16 md:py-20">
        <div className="container mx-auto max-w-5xl px-4">
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              How Families Use It
            </p>
            <h2 className="mt-2 font-serif text-3xl font-medium tracking-tight text-primary sm:text-4xl">
              A calm four-step rhythm before, during, and after the service
            </h2>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {TIMELINE_STEPS.map((item) => {
              const Icon = item.icon
              return (
                <Card key={item.step} className="border-gold/25 bg-card shadow-2xs">
                  <CardContent className="space-y-3 p-6 sm:p-7">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-[0.14em] text-primary/75">
                        Step {item.step} &middot; {item.timing}
                      </span>
                      <div className="flex h-9 w-9 items-center justify-center rounded-full border border-gold/30 bg-secondary/60 text-primary">
                        <Icon className="h-4 w-4" />
                      </div>
                    </div>
                    <h3 className="font-serif text-2xl font-medium text-primary">
                      {item.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {item.description}
                    </p>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>
      </section>

      {/* Practical Venue Tips */}
      <section className="container mx-auto max-w-4xl px-4 pt-16">
        <div className="rounded-2xl border border-gold/25 bg-card p-7 sm:p-10">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            <QrCode className="h-4 w-4 text-primary" />
            <span>Practical Tips from Families</span>
          </div>
          <h2 className="mt-2 font-serif text-2xl font-medium text-primary sm:text-3xl">
            Helpful details for the day of the gathering
          </h2>
          <div className="mt-6 grid gap-6 sm:grid-cols-3 text-sm">
            <div className="space-y-1.5">
              <h3 className="font-medium text-foreground flex items-center gap-1.5">
                <Printer className="h-4 w-4 text-primary" />
                Print at least 2.5 cm wide
              </h3>
              <p className="leading-relaxed text-muted-foreground text-xs sm:text-sm">
                On a printed Order of Service, sizing the QR square to at least 2.5 cm (1 inch) lets guests scan effortlessly even in dim chapel or reception lighting.
              </p>
            </div>
            <div className="space-y-1.5">
              <h3 className="font-medium text-foreground flex items-center gap-1.5">
                <Smartphone className="h-4 w-4 text-primary" />
                Seed 5–10 photos beforehand
              </h3>
              <p className="leading-relaxed text-muted-foreground text-xs sm:text-sm">
                Uploading a handful of favourite photos and one warm tribute before the service makes guests feel immediately welcomed to add their own.
              </p>
            </div>
            <div className="space-y-1.5">
              <h3 className="font-medium text-foreground flex items-center gap-1.5">
                <PlayCircle className="h-4 w-4 text-primary" />
                Adjustable slideshow pace
              </h3>
              <p className="leading-relaxed text-muted-foreground text-xs sm:text-sm">
                Open your memorial&apos;s Gallery on any laptop connected via HDMI, click Start Reception Slideshow, and set a gentle 7- or 10-second pace.
              </p>
            </div>
          </div>

          <LeafDivider className="my-7" />

          <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
            <div>
              <p className="font-serif text-xl font-medium text-primary">
                Ready to prepare a space for your loved one?
              </p>
              <p className="text-xs sm:text-sm text-muted-foreground">
                Free forever, private until you publish, with your printable QR kit ready immediately.
              </p>
            </div>
            <Button
              asChild
              size="lg"
              className="shrink-0 rounded-full bg-primary px-7 text-primary-foreground hover:bg-primary/90"
            >
              <Link href="/create">
                Begin Memorial
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  )
}
