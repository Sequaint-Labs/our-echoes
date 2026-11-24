import Link from "next/link"
import { Card, CardContent } from "@/components/ui/card"
import type { OriginStoryContent } from "@/lib/platform-settings/origin-story"
import { shouldRenderOriginSurface } from "@/lib/origin-story/visibility.mjs"

type DignitySupportPromptProps = {
  content: OriginStoryContent
  siteSlug: string | null
  canonicalOrigin?: string | null
}

export function DignitySupportPrompt({
  content,
  canonicalOrigin = null,
}: DignitySupportPromptProps) {
  if (!shouldRenderOriginSurface(content.donationVisibility) || content.supportPromptMode === "off") {
    return null
  }

  const base = canonicalOrigin ? canonicalOrigin.replace(/\/$/, "") : ""
  const supportHref = `${base}/support`
  const storyHref = `${base}/our-story`

  return (
    <Card className="border-gold/20 bg-card/60 shadow-none">
      <CardContent className="space-y-2.5 px-5 py-4 text-center text-sm text-muted-foreground">
        <p className="leading-relaxed">
          Our mission is to keep memorials free, simple, and respectful for every family. OurEchoes.org is supported by voluntary contributions only — never adverts, pop-ups, or selling family data.
        </p>
        {content.donationVisibility === "full" ? (
          <p className="leading-relaxed">{content.homeExcerpt}</p>
        ) : null}
        <div className="flex flex-wrap items-center justify-center gap-4 pt-0.5 text-xs">
          <Link href={supportHref} className="font-medium text-primary underline underline-offset-4 hover:text-primary/80">
            Support OurEchoes.org
          </Link>
          <span aria-hidden="true" className="text-gold/50">&bull;</span>
          <Link href={storyHref} className="text-primary/80 underline underline-offset-4 hover:text-primary">
            Read Our Story
          </Link>
        </div>
      </CardContent>
    </Card>
  )
}
