import { CookiePreferencesLink } from "@/components/analytics/cookie-preferences-link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export const metadata = {
  title: "Privacy Policy | OurEchoes.org",
  description: "EU-first privacy baseline for how OurEchoes.org collects, uses, and protects personal data.",
}

export default function PrivacyPolicyPage() {
  return (
    <div className="py-8 md:py-12">
      <div className="container mx-auto max-w-4xl px-4">
        <Card className="border-gold/30">
          <CardHeader>
            <CardTitle className="text-3xl text-primary md:text-4xl">Privacy Policy</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6 text-sm leading-relaxed text-muted-foreground md:text-base">
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">EU-first baseline</h2>
              <p>
                OurEchoes.org applies a GDPR-aligned baseline by default. We process personal data only where there is a
                lawful basis, and we limit collection to what is needed to operate memorial services and moderation.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Data we collect</h2>
              <ul className="list-disc space-y-1 pl-5">
                <li>account data such as name, email, and authentication identifiers;</li>
                <li>member contributions such as tribute messages, media uploads, and comments;</li>
                <li>operational and security logs, including moderation reason codes and timestamps;</li>
                <li>limited technical diagnostics required for reliability and abuse prevention.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">How we use data</h2>
              <p>
                We use data to provide memorial pages, enable contribution workflows, maintain platform safety, and
                enforce policy obligations. Abuse is not tolerated, and account suspension may occur immediately where
                policy or safety violations are detected.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Cookies and analytics</h2>
              <p>
                OurEchoes.org uses two categories of cookies and similar technologies:
              </p>
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  <strong>Essential</strong> — required for authentication, security, and core memorial site
                  functionality. These are always on and do not require consent.
                </li>
                <li>
                  <strong>Analytics</strong> — provided by{" "}
                  <a
                    href="https://policies.google.com/privacy"
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    Google Analytics 4
                  </a>{" "}
                  (loaded through Google Tag Manager) and{" "}
                  <a
                    href="https://posthog.com/privacy"
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    PostHog
                  </a>
                  . These help us understand aggregated platform usage so we can keep memorial sites running smoothly.
                </li>
              </ul>
              <p>
                Until you grant analytics consent, OurEchoes.org operates under{" "}
                <strong>Google Consent Mode v2</strong> defaults: Google tags fire only as cookieless, redacted pings
                (no advertising identifiers, URL passthrough only) and PostHog runs with memory-only persistence,
                no session recording, and no identified profile. The legal basis for these anonymized signals is our
                legitimate interest in platform reliability and abuse prevention.
              </p>
              <p>
                After you grant analytics consent, Google Analytics may set its standard cookies (`_ga`, `_ga_*`),
                PostHog may set its `ph_*` cookies and localStorage entries, and — when you are signed in — we may
                associate events with your Supabase user id so we can debug issues and analyze feature usage. The
                legal basis for this identified analytics is your consent.
              </p>
              <p>
                We do <strong>not</strong> show advertising on OurEchoes.org. The Marketing category exists only as a
                future-proof toggle and is off by default.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Manage your cookie choices</h2>
              <p>
                You can change your cookie and analytics preferences at any time using the{" "}
                <CookiePreferencesLink className="underline">
                  Cookie preferences
                </CookiePreferencesLink>{" "}
                control in the site footer. Withdrawing consent stops further identified collection, opts you out of
                PostHog capture, and clears stored PostHog identifiers from this browser. Your choice is stored in a
                first-party cookie (`oe_consent`) for 180 days; we will re-prompt after that window or if our consent
                model changes.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Retention and access</h2>
              <p>
                We retain personal data only for as long as necessary for service delivery, legal compliance, dispute
                handling, and safeguarding obligations. Access is restricted by role and least-privilege principles.
                Analytics retention follows the providers&apos; defaults (see Google&apos;s and PostHog&apos;s policies
                linked above); we do not extend retention beyond what each provider requires for the service.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Your rights</h2>
              <p>
                Depending on location, you may request access, correction, deletion, objection, restriction, and
                portability of your personal data. You may also request a review of moderation outcomes, and you may
                withdraw analytics consent at any time via the Cookie preferences control above.
              </p>
            </section>

            <p className="text-xs">Last updated: 26 April 2026</p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
