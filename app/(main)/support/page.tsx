import Link from "next/link"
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
      </div>
    </div>
  )
}
