import Link from "next/link"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getOriginStoryContent } from "@/lib/origin-story/content"
import { shouldRenderOriginSurface } from "@/lib/origin-story/visibility.mjs"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"

type SupportPageProps = {
  searchParams?: Record<string, string | string[] | undefined>
}

export default async function SupportPage({ searchParams }: SupportPageProps) {
  const siteContext = await resolveCurrentSite(searchParams)
  const originStory = await getOriginStoryContent(siteContext.site?.id ?? null)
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
              Donation infrastructure is currently in scaffold mode. Payment flows and receipts will be introduced in the next donation architecture phases.
            </p>
            <p>
              For now, this page defines final UX tone and placements so support remains respectful, transparent, and secondary to memory-sharing.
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
