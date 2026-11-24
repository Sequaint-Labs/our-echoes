import { CookiePreferencesLink } from "@/components/analytics/cookie-preferences-link"
import { ReportConcernDialog } from "@/components/moderation/report-concern-dialog"
import { DignitySupportPrompt } from "@/components/support/dignity-support-prompt"
import { GoldFlourish } from "@/components/gold-flourish"
import { EchoesMark } from "@/components/branding/echoes-mark"
import { getOriginStorySettings } from "@/lib/platform-settings/origin-story"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import Link from "next/link"

export async function Footer() {
  const siteContext = await resolveCurrentSite()
  const originStory = await getOriginStorySettings()

  return (
    <footer className="mt-auto">
      <GoldFlourish />
      <div className="bg-secondary/50 py-8">
        <div className="container mx-auto px-4">
          <div className="mx-auto mb-4 max-w-3xl">
            <DignitySupportPrompt content={originStory} siteSlug={siteContext.site?.slug ?? null} />
          </div>
          <div className="flex flex-col items-center text-center gap-4">
            <EchoesMark size={26} plain className="text-primary/40" />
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
              <Link href="/support" className="hover:text-primary">
                Support OurEchoes.org
              </Link>
              <ReportConcernDialog
                siteId={siteContext.site?.id ?? null}
                siteSlug={siteContext.site?.slug ?? null}
                trigger={
                  <button type="button" className="hover:text-primary cursor-pointer">
                    Report a concern
                  </button>
                }
              />
              <CookiePreferencesLink />
            </div>
            <p className="text-xs text-muted-foreground/70">
              Made by{" "}
              <a
                href="https://www.sequaint.com"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-muted-foreground hover:text-primary"
              >
                Sequaint Labs
              </a>
            </p>
          </div>
        </div>
      </div>
    </footer>
  )
}
