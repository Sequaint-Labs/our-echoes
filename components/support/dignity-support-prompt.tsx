import Link from "next/link"
import { Card, CardContent } from "@/components/ui/card"
import type { OriginStoryContent } from "@/lib/origin-story/content"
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
          OurEchoes.org helps families create free, respectful memorial spaces. OurEchoes.org is supported by voluntary contributions only. Support prompts stay optional and never interrupt memorial moments.
        </p>
        {content.donationVisibility === "full" ? (
          <p>{content.homeExcerpt}</p>
        ) : (
          <p>{content.lightReference}</p>
        )}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link href={supportHref} className="font-medium text-primary underline underline-offset-4">
            View support options
          </Link>
          <Link href={storyHref} className="text-primary/80 underline underline-offset-4">
            Read Our Story
          </Link>
        </div>
      </CardContent>
    </Card>
  )
}
