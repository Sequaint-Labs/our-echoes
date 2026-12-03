import Link from "next/link"
import { CookiePreferencesLink } from "@/components/analytics/cookie-preferences-link"
import { ReportConcernDialog } from "@/components/moderation/report-concern-dialog"
import { DignitySupportPrompt } from "@/components/support/dignity-support-prompt"
import { GoldFlourish } from "@/components/gold-flourish"
import { EchoesMark } from "@/components/branding/echoes-mark"
import { CANONICAL_PLATFORM_ORIGIN, getSiteOrigin } from "@/lib/env/site-origin"
import { getOriginStorySettings } from "@/lib/platform-settings/origin-story"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"

export async function Footer() {
  const siteContext = await resolveCurrentSite()
  const [originStory, basics] = await Promise.all([
    getOriginStorySettings(),
    siteContext.site ? getMemorialBasics(siteContext.site.id) : Promise.resolve(null),
  ])
  const footerTributeLine = basics?.footerTributeLine ?? null

  const isTenantSubdomain = siteContext.source === "tenant-host"
  const canonicalOrigin = isTenantSubdomain ? getSiteOrigin() : null
  const fromQuery =
    isTenantSubdomain && siteContext.site?.slug
      ? `?from=${encodeURIComponent(siteContext.site.slug)}`
      : ""
  const canonicalHref = (path: string) =>
    canonicalOrigin ? `${canonicalOrigin}${path}${fromQuery}` : path

  return (
    <footer className="mt-auto relative z-10">
      <GoldFlourish />
      <div className="bg-secondary/45 py-10">
        <div className="container mx-auto px-4">
          {siteContext.site && footerTributeLine ? (
            <p className="mx-auto mb-5 max-w-2xl text-center font-serif text-sm md:text-base text-primary/90">
              {footerTributeLine}
            </p>
          ) : null}
          <div className="mx-auto mb-6 max-w-3xl">
            <DignitySupportPrompt
              content={originStory}
              siteSlug={siteContext.site?.slug ?? null}
              canonicalOrigin={canonicalOrigin}
            />
          </div>

          <div className="flex flex-col items-center gap-4 text-center">
            <EchoesMark size={26} plain className="text-primary/45" />

            {siteContext.site ? (
              <p className="text-xs text-muted-foreground">
                <a
                  href={CANONICAL_PLATFORM_ORIGIN}
                  className="font-medium text-primary/85 underline decoration-gold/40 underline-offset-4 hover:text-primary"
                >
                  Created on OurEchoes.org &middot; Free, ad-free memorials
                </a>
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-foreground/80">
              <Link href={canonicalHref("/our-story")} className="transition-colors hover:text-primary">
                Our Story
              </Link>
              <Link href={canonicalHref("/for-services")} className="transition-colors hover:text-primary">
                For Memorial Services
              </Link>
              <Link href={canonicalHref("/support")} className="transition-colors hover:text-primary">
                Support OurEchoes.org
              </Link>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
              <Link href={canonicalHref("/acceptable-use")} className="transition-colors hover:text-primary">
                Acceptable Use
              </Link>
              <Link href={canonicalHref("/privacy-policy")} className="transition-colors hover:text-primary">
                Privacy Policy
              </Link>
              <Link href={canonicalHref("/terms-of-service")} className="transition-colors hover:text-primary">
                Terms of Service
              </Link>
              <ReportConcernDialog
                siteId={siteContext.site?.id ?? null}
                siteSlug={siteContext.site?.slug ?? null}
                triggerLabel="Report a concern"
                triggerClassName="cursor-pointer transition-colors hover:text-primary"
              />
              <CookiePreferencesLink />
            </div>

            <p className="text-xs text-muted-foreground/70">
              Stewarded by{" "}
              <a
                href="https://www.sequaint.com"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-muted-foreground hover:text-primary transition-colors"
              >
                Sequaint Labs
              </a>
              {" "}&middot;{" "}
              <a
                href="https://github.com/Sequaint-Labs/our-echoes"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-muted-foreground hover:text-primary transition-colors"
              >
                Open source on GitHub
              </a>
            </p>
          </div>
        </div>
      </div>
    </footer>
  )
}
