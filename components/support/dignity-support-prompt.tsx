import Link from "next/link"
import { Card, CardContent } from "@/components/ui/card"
import type { OriginStoryContent } from "@/lib/platform-settings/origin-story"
import { shouldRenderOriginSurface } from "@/lib/origin-story/visibility.mjs"

type DignitySupportPromptProps = {
  content: OriginStoryContent
  siteSlug: string | null
}

export function DignitySupportPrompt({ content, siteSlug }: DignitySupportPromptProps) {
  if (!shouldRenderOriginSurface(content.donationVisibility) || content.supportPromptMode === "off") {
    return null
  }

  const siteQuery = siteSlug ? `?site=${encodeURIComponent(siteSlug)}` : ""
  const supportHref = `/support${siteQuery}`
  const storyHref = `/our-story${siteQuery}`

  return (
    <Card className="border-gold/25 bg-background/60">
      <CardContent className="space-y-2 p-4 text-center text-sm text-muted-foreground">
        <p>
          Our mission is to keep memorials free, simple, and respectful for every family. OurEchoes.org is supported by voluntary contributions only. We don&apos;t run adverts and don&apos;t sell your data.
        </p>
        {content.donationVisibility === "full" ? <p>{content.homeExcerpt}</p> : null}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link href={supportHref} className="font-medium text-primary underline underline-offset-4">
            View support options
          </Link>
          <Link href={storyHref} className="text-primary/80 underline underline-offset-4">
            Read Our Story
          </Link>
        </div>
        <p className="pt-2 text-xs font-semibold text-muted-foreground/80">
          Abuse is not tolerated and may result in immediate account suspension.
        </p>
      </CardContent>
    </Card>
  )
}
