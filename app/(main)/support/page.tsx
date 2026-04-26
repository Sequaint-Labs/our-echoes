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
              Voluntary donations keep memorials free and ad-free. Every contribution supports OurEchoes.org as a whole.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <DonateForm />
            <div className="space-y-3 text-sm text-muted-foreground">
              <p>
                Donations are processed by Stripe. You&apos;ll receive a Stripe receipt by email shortly after a successful payment.
              </p>
              <p>
                In the meantime, thank you for being here. Every memorial you help build, every memory you share, is its own kind of support.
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
