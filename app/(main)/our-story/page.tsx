import Link from "next/link"
import { ArrowRight, ExternalLink, Heart } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { GoldFlourish, LeafDivider } from "@/components/gold-flourish"
import { getOriginStorySettings } from "@/lib/platform-settings/origin-story"

export const metadata = {
  title: "Our Story | OurEchoes.org",
  description:
    "A note from Bryan Nelson on why OurEchoes.org exists: keeping family memories alive in a quiet, lasting, ad-free place.",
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
  const isDefaultSingleParagraph = paragraphs.length <= 1

  return (
    <div className="py-12 md:py-20">
      <div className="container mx-auto max-w-3xl px-4">
        <div className="mb-10 text-center">
          <p className="font-serif italic text-lg text-primary/75 md:text-xl">
            A Founder&apos;s Note
          </p>
          <h1 className="mt-1 font-serif text-4xl font-medium tracking-tight text-primary md:text-5xl">
            {originStory.storyTitle}
          </h1>
          <GoldFlourish variant="ornate" className="mx-auto mt-3 max-w-sm" />
        </div>

        <Card className="border-gold/25 bg-card shadow-sm">
          <CardContent className="space-y-6 p-7 sm:p-10 md:p-12">
            <div className="space-y-5 text-base leading-relaxed text-foreground/85 sm:text-[17px]">
              {paragraphs.map((para, idx) => (
                <p key={idx} className={idx === 0 ? "first-letter:float-left first-letter:mr-3 first-letter:font-serif first-letter:text-5xl first-letter:leading-none first-letter:text-primary" : ""}>
                  {para}
                </p>
              ))}

              {isDefaultSingleParagraph && (
                <>
                  <p>
                    In the days after losing my dad, Peter Nelson, our family wanted one calm place where cousins across continents, lifelong colleagues, and neighbours could gather the photographs in their shoeboxes and the stories only they knew — without being asked to download an app, dodge flower-shop banners, or worry that a subscription lapse might one day lock those memories away.
                  </p>
                  <p>
                    Building{" "}
                    <a
                      href="https://peter.tudhopenelson.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-primary underline decoration-gold/60 underline-offset-4 hover:text-primary/80"
                    >
                      peter.tudhopenelson.com
                    </a>{" "}
                    gave us something deeply comforting both at his Celebration of Life and in the quiet months afterward. OurEchoes.org is my way of passing that same peaceful, heirloom space on to every family who needs one.
                  </p>
                </>
              )}
            </div>

            <LeafDivider className="py-2" />

            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="font-serif italic text-xl text-primary">
                  With warmth,
                </p>
                <p className="mt-1 font-serif text-2xl font-medium text-foreground">
                  Bryan Nelson
                </p>
                <p className="text-xs tracking-wide uppercase text-muted-foreground mt-0.5">
                  Founder, OurEchoes.org &middot; In memory of Peter Nelson
                </p>
              </div>

              <a
                href="https://peter.tudhopenelson.com"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline decoration-gold/50 underline-offset-4 hover:text-primary/80"
              >
                Visit Peter&apos;s memorial
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </CardContent>
        </Card>

        <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button asChild size="lg" className="bg-primary hover:bg-primary/90">
            <Link href="/create">
              <Heart className="mr-2 h-4 w-4" />
              Create a Memorial
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="border-gold/30">
            <Link href="/for-services">
              Planning a Celebration of Life
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
