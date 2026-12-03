import { CookiePreferencesLink } from "@/components/analytics/cookie-preferences-link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export const metadata = {
  title: "Privacy Policy | OurEchoes.org",
  description: "EU-first privacy baseline for how Sequaint Labs collects, uses, and protects personal data on OurEchoes.org.",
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
              <h2 className="text-lg font-semibold text-foreground">Data controller and EU-first baseline</h2>
              <p>
                OurEchoes.org is operated by <strong>Sequaint Labs</strong>, which acts as the data controller for
                personal data processed through this platform. We apply an EU/GDPR-aligned privacy baseline by default,
                process personal data only where there is a valid lawful basis (such as contract performance, legitimate
                interests in platform safety, legal obligations, or explicit consent), and limit collection to what is
                needed to operate memorial sites responsibly.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Data we collect</h2>
              <ul className="list-disc space-y-1 pl-5">
                <li>account data such as name, email, and authentication identifiers;</li>
                <li>member contributions such as tribute messages, photo/video uploads, and comments;</li>
                <li>trust, safety, and feedback reports submitted through first-party forms;</li>
                <li>operational and security logs, including moderation reason codes, dispute holds, and timestamps;</li>
                <li>limited technical diagnostics required for reliability and abuse prevention.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Memorial privacy modes &amp; search indexing</h2>
              <p>
                Every newly created memorial defaults to non-indexed (<code>noindex</code>) so search engines do not
                automatically catalog private family spaces. Memorial Admins may choose between <strong>Public</strong>,{" "}
                <strong>Unlisted (link-only)</strong>, <strong>Passcode-Protected</strong>{" "}(shared PIN checked with an
                HttpOnly session cookie), and <strong>Invited Members Only</strong>{" "}visibility modes, and may close new
                public contributions at any time.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">How we use data &amp; service providers</h2>
              <p>
                We use personal data to host memorial pages, enforce family-only visibility, run automated safety and
                moderation screening, and respond to stewardship or legal requests. Trusted infrastructure processors
                include Supabase (database and storage), Vercel (application hosting), Resend (transactional email), and
                Cloudflare (bot and Turnstile verification). Where processing involves cross-border transfers outside the
                EEA, transfers rely on approved safeguards such as Standard Contractual Clauses or adequacy decisions.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Cookies and analytics</h2>
              <p>
                OurEchoes.org uses two categories of cookies and similar technologies:
              </p>
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  <strong>Essential</strong> — required for authentication, security, passcode unlocks, and core
                  memorial site functionality. These are always on and do not require consent.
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
                After you grant analytics consent, Google Analytics may set its standard cookies (<code>_ga</code>,{" "}
                <code>_ga_*</code>), PostHog may set its <code>ph_*</code>{" "}cookies and localStorage entries, and — when
                you are signed in — we may associate events with your Supabase user id so we can debug issues and
                analyze feature usage. The legal basis for this identified analytics is your consent.
              </p>
              <p>
                We do <strong>not</strong>{" "}show advertising on OurEchoes.org. The Marketing category exists only as a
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
                first-party cookie (<code>oe_consent</code>) for 180 days; we will re-prompt after that window or if our
                consent model changes.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Retention and access</h2>
              <p>
                We retain personal data only for as long as necessary for memorial hosting, legal compliance, dispute
                handling, and safeguarding obligations. Access is restricted by role and least-privilege principles.
                Memorial Admins may export memorial data or schedule a soft deletion (with a 7-day grace window) from
                site settings. Analytics retention follows the providers&apos; defaults (see Google&apos;s and
                PostHog&apos;s policies linked above).
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Your GDPR rights &amp; contact details</h2>
              <p>
                Under the GDPR and applicable data protection laws, you may request access, rectification, erasure,
                restriction, objection, or portability of your personal data, or lodge a complaint with your local EU
                supervisory authority. To exercise privacy rights or contact Sequaint Labs:
              </p>
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  <strong>Privacy, GDPR &amp; Trust &amp; Safety contact:</strong>{" "}
                  <a href="mailto:hello@ourechoes.org" className="underline">
                    hello@ourechoes.org
                  </a>
                </li>
                <li>
                  <strong>Urgent safety or living-person reports:</strong>{" "}Use the <em>Report a concern</em>{" "}link in any page footer (or email{" "}
                  <a href="mailto:hello@ourechoes.org" className="underline">
                    hello@ourechoes.org
                  </a>
                  ).
                </li>
              </ul>
            </section>

            <p className="text-xs">Last updated: 24 November 2026</p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
