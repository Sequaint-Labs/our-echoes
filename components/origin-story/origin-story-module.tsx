import Link from "next/link"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { OriginStoryContent } from "@/lib/platform-settings/origin-story"
import { shouldRenderOriginSurface } from "@/lib/origin-story/visibility.mjs"

type OriginStoryModuleProps = {
  content: OriginStoryContent
}

export function OriginStoryModule({ content }: OriginStoryModuleProps) {
  if (!shouldRenderOriginSurface(content.homeVisibility)) {
    return null
  }

  const storyHref = "/our-story"
  const bodyText = content.homeVisibility === "full" ? content.storyBody : content.homeExcerpt

  return (
    <Card className="border-gold/30 bg-secondary/20">
      <CardHeader>
        <CardTitle className="text-primary">{content.homeTitle}</CardTitle>
        <CardDescription>{content.lightReference}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm leading-relaxed text-muted-foreground">{bodyText}</p>
        <Link href={storyHref} className="text-sm font-medium text-primary underline underline-offset-4">
          Read the full Our Story
        </Link>
      </CardContent>
    </Card>
  )
}
