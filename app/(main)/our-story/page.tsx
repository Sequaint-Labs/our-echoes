import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { getOriginStorySettings } from "@/lib/platform-settings/origin-story"

export default async function OurStoryPage() {
  const originStory = await getOriginStorySettings()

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
