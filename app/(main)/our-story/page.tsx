import Link from "next/link"
import { ArrowRight, ExternalLink, Heart } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { BotanicalRuleDivider } from "@/components/marketing/homepage-graphics"
import { EditorialReveal } from "@/components/motion/editorial-reveal"
import { getOriginStorySettings } from "@/lib/platform-settings/origin-story"

export const metadata = {
  title: "Our Story | OurEchoes.org",
  description:
    "A note from Bryan Nelson on why OurEchoes.org exists: free, ad-free, open-source memorial websites for families, sustained by voluntary donations.",
}

function splitParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0)
}

export default async function OurStoryPage() {
  const originStory = await getOriginStorySettings()
  const paragraphs = splitParagraphs(originStory.storyBody)

  return (
    <div className="py-12 md:py-20">
      <div className="container mx-auto max-w-3xl px-4">
        <div className="mb-10 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Founder&apos;s note
          </p>
          <h1 className="mt-2 font-serif text-4xl font-medium tracking-tight text-primary md:text-5xl">
            {originStory.storyTitle}
          </h1>
          <BotanicalRuleDivider className="mt-2" />
        </div>

        <EditorialReveal>
          <Card className="border-border bg-card shadow-xs">
            <CardContent className="space-y-6 p-7 sm:p-10 md:p-12">
              <div className="space-y-5 text-base leading-relaxed text-foreground/85 sm:text-[17px]">
                {paragraphs.map((para, idx) => (
                  <p key={idx}>
                    {para}
                  </p>
                ))}
              </div>

              <div className="flex flex-col gap-4 border-t border-border pt-6 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="font-serif text-2xl font-medium text-foreground">
                    Bryan Nelson
                  </p>
                  <p className="mt-0.5 text-xs uppercase tracking-wide text-muted-foreground">
                    Founder, OurEchoes.org &middot; Stewarded by Sequaint Labs
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-5 text-sm">
                  <a
                    href="https://github.com/Sequaint-Labs/our-echoes"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-medium text-primary underline decoration-primary/40 underline-offset-4 transition-colors duration-180 hover:text-primary/80"
                  >
                    <span>Source on GitHub</span>
                    <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                  </a>
                  <a
                    href="https://peter.tudhopenelson.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-medium text-primary underline decoration-primary/40 underline-offset-4 transition-colors duration-180 hover:text-primary/80"
                  >
                    <span>Visit peter.tudhopenelson.com</span>
                    <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            </CardContent>
          </Card>
        </EditorialReveal>

        <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button asChild size="lg" className="rounded-full bg-primary px-7 hover:bg-primary/90">
            <Link href="/create">
              <Heart className="mr-2 h-4 w-4" />
              Start a memorial
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="group rounded-full">
            <Link href="/for-services">
              Service guide
              <ArrowRight className="ml-2 h-4 w-4 transition-transform duration-200 motion-safe:group-hover:translate-x-0.5" />
            </Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
