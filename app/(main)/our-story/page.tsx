import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { getOriginStoryContent } from "@/lib/origin-story/content"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"

type OurStoryPageProps = {
  searchParams?: Record<string, string | string[] | undefined>
}

export default async function OurStoryPage({ searchParams }: OurStoryPageProps) {
  const siteContext = await resolveCurrentSite(searchParams)
  const originStory = await getOriginStoryContent(siteContext.site?.id ?? null)

  return (
    <div className="py-8 md:py-12">
      <div className="container mx-auto max-w-4xl px-4">
        <Card className="border-gold/30">
          <CardHeader>
            <CardTitle className="text-3xl text-primary md:text-4xl">{originStory.storyTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6 text-muted-foreground">
            <p className="leading-relaxed">{originStory.storyBody}</p>
            <p className="text-sm">{originStory.lightReference}</p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
