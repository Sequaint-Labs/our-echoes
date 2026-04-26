import Link from "next/link"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getOriginStorySettings } from "@/lib/platform-settings/origin-story"
import { shouldRenderOriginSurface } from "@/lib/origin-story/visibility.mjs"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"

type SupportPageProps = {
  searchParams?: Record<string, string | string[] | undefined>
}

export default async function SupportPage({ searchParams }: SupportPageProps) {
  const siteContext = await resolveCurrentSite(searchParams)
  const originStory = await getOriginStorySettings()
  const siteQuery = siteContext.site ? `?site=${encodeURIComponent(siteContext.site.slug)}` : ""

  return (
    <div className="py-8 md:py-12">
      <div className="container mx-auto max-w-4xl px-4 space-y-6">
        <Card className="border-gold/25">
          <CardHeader>
            <CardTitle className="text-3xl text-primary">Support OurEchoes.org</CardTitle>
            <CardDescription>Voluntary support keeps memorials free and ad-free.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-muted-foreground">
            <p>
              Donations are coming soon. We&apos;re putting the finishing touches on a simple, secure way to contribute &mdash; no fees buried in the fine print, no pressure, just a quiet way to help keep OurEchoes.org free for every family.
            </p>
            <p>
              In the meantime, thank you for being here. Every memorial you help build, every memory you share, is its own kind of support.
            </p>
            {originStory.supportPromptMode === "off" ? (
              <div className="rounded-md border border-border/70 bg-secondary/25 p-4">
                <p>Support prompts are currently disabled for this surface.</p>
              </div>
            ) : originStory.supportPromptMode === "footer_only" ? (
              <div className="rounded-md border border-border/70 bg-secondary/25 p-4">
                <p>Support prompts are currently shown in the footer only for a low-emphasis experience.</p>
              </div>
            ) : shouldRenderOriginSurface(originStory.donationVisibility) ? (
              <div className="rounded-md border border-border/70 bg-secondary/25 p-4">
                <p>{originStory.lightReference}</p>
                {originStory.donationVisibility === "full" ? (
                  <p className="mt-2">{originStory.homeExcerpt}</p>
                ) : null}
                <Link href={`/our-story${siteQuery}`} className="mt-2 inline-block text-primary underline underline-offset-4">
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
