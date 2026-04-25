import { DignitySupportPrompt } from "@/components/support/dignity-support-prompt"
import { GoldFlourish } from "@/components/gold-flourish"
import { getOriginStoryContent } from "@/lib/origin-story/content"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import Link from "next/link"

export async function Footer() {
  const siteContext = await resolveCurrentSite()
  const originStory = await getOriginStoryContent(siteContext.site?.id ?? null)

  return (
    <footer className="mt-auto">
      <GoldFlourish />
      <div className="bg-secondary/50 py-8">
        <div className="container mx-auto px-4">
          <div className="mx-auto mb-4 max-w-3xl">
            <DignitySupportPrompt content={originStory} siteSlug={siteContext.site?.slug ?? null} />
          </div>
          <div className="flex flex-col items-center text-center gap-4">
            <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-muted-foreground">
              <Link href="/acceptable-use" className="hover:text-primary">
                Acceptable Use
              </Link>
              <Link href="/privacy-policy" className="hover:text-primary">
                Privacy Policy
              </Link>
              <Link href="/terms-of-service" className="hover:text-primary">
                Terms of Service
              </Link>
            </div>
            <p className="text-xs text-muted-foreground/80">
              Abuse is not tolerated and may result in immediate account suspension.
            </p>
            <p className="text-xs text-muted-foreground/60">
              {siteContext.site
                ? "A tribute by Elaine, Bryan, Nadine, and John. Made with love."
                : "Our Echoes helps families create free, respectful memorial spaces."}
            </p>
          </div>
        </div>
      </div>
    </footer>
  )
}
