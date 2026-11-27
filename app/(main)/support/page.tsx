import Link from "next/link"
import { ExternalLink } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getOriginStorySettings } from "@/lib/platform-settings/origin-story"
import { shouldRenderOriginSurface } from "@/lib/origin-story/visibility.mjs"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import { DonateForm } from "./donate-form"
import { DonationPageViewTracker } from "./donation-page-view-tracker"

type SupportPageProps = {
  searchParams?: Record<string, string | string[] | undefined>
}

export default async function SupportPage({ searchParams }: SupportPageProps) {
  const siteContext = await resolveCurrentSite(searchParams)
  const originStory = await getOriginStorySettings()
  const siteQuery = siteContext.site ? `?site=${encodeURIComponent(siteContext.site.slug)}` : ""

  return (
    <div className="py-8 md:py-12">
      <DonationPageViewTracker path="/support" />
      <div className="container mx-auto max-w-3xl px-4 space-y-6">
        <Card className="border-gold/25">
          <CardHeader>
            <CardTitle className="text-3xl text-primary">Support OurEchoes.org</CardTitle>
            <CardDescription>
              Voluntary contributions cover hosting and storage so families never face banner ads or annual renewal bills.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <DonateForm />
            <div className="space-y-3 text-sm text-muted-foreground">
              <p>
                Donations are processed by Stripe. You&apos;ll receive a Stripe receipt by email shortly after a payment succeeds.
              </p>
              <p>
                Whether or not you choose to donate, every memorial on OurEchoes stays online and free of advertising.
              </p>
            </div>
            {originStory.supportPromptMode === "off" ? null : shouldRenderOriginSurface(
                originStory.donationVisibility,
              ) ? (
              <div className="rounded-md border border-border/70 bg-secondary/25 p-4">
                <p className="text-sm">{originStory.lightReference}</p>
                {originStory.donationVisibility === "full" ? (
                  <p className="mt-2 text-sm">{originStory.homeExcerpt}</p>
                ) : null}
                <Link
                  href={`/our-story${siteQuery}`}
                  className="mt-2 inline-block text-sm text-primary underline underline-offset-4"
                >
                  Read Our Story
                </Link>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-xs">
          <CardHeader className="pb-3">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Open source &middot; GNU AGPL v3.0
            </p>
            <CardTitle className="font-serif text-2xl font-medium text-primary">
              Why OurEchoes is open source
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm leading-relaxed text-foreground/85 sm:text-[15px]">
            <p>
              OurEchoes.org is hosted for free and sustained by voluntary contributions &mdash; no ads, no upsells, and no annual renewal bills. Because we aren&apos;t locking families into a commercial subscription, there is no reason to keep the software behind closed doors.
            </p>
            <p>
              The entire platform is published under the GNU Affero General Public License (AGPL-3.0). Anyone can inspect how photographs, family-only permissions, and backups work, report an issue, or self-host their own instance. Paired with one-click full-resolution ZIP exports on every memorial, a family&apos;s memories are never locked into a proprietary service.
            </p>
            <div className="flex flex-wrap items-center gap-5 pt-1 text-sm">
              <a
                href="https://github.com/Sequaint-Labs/our-echoes"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-primary underline decoration-primary/40 underline-offset-4 hover:text-primary/80"
              >
                <span>Source on GitHub</span>
                <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
              </a>
              <Link
                href={`/our-story${siteQuery}`}
                className="text-muted-foreground underline underline-offset-4 hover:text-primary"
              >
                Read Our Story
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
