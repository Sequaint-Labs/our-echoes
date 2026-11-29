import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export const metadata = {
  title: "Acceptable Use & Community Policy | OurEchoes.org",
  description: "Community standards, moderation rules, and EU DSA notice-and-action channels for OurEchoes.org.",
}

export default function AcceptableUsePage() {
  return (
    <div className="py-8 md:py-12">
      <div className="container mx-auto max-w-4xl px-4">
        <Card className="border-gold/30">
          <CardHeader>
            <CardTitle className="text-3xl text-primary md:text-4xl">Acceptable Use &amp; Community Policy</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6 text-sm leading-relaxed text-muted-foreground md:text-base">
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Purpose of the platform</h2>
              <p>
                OurEchoes.org (operated by <strong>Sequaint Labs</strong>) exists to preserve memory, support grieving
                families, and host respectful tribute content. Members and visitors must engage with dignity and
                compassion.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Prohibited behavior &amp; memorial violations</h2>
              <p>You must not create memorials, post, upload, or share content that includes:</p>
              <ul className="list-disc space-y-1 pl-5">
                <li>memorials created for living people, prank pages, or impersonated memorials;</li>
                <li>unauthorized family takeovers, misrepresentation of next-of-kin authority, or abusive dispute conduct;</li>
                <li>grief trolling, abuse, harassment, intimidation, hate speech, or threats;</li>
                <li>illegal material, non-consensual intimate imagery, CSAM, or copyright-infringing uploads;</li>
                <li>scam links, phishing, cryptocurrency/investment spam, or disruptive automated payloads;</li>
                <li>private personal data published without clear permission.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Moderation Shield, Dispute Hold &amp; enforcement</h2>
              <p>
                Abuse is not tolerated on this platform. Our automated <strong>Moderation Shield</strong>{" "}screens
                high-risk guest submissions (such as scam URLs, severe harassment, or malicious payloads) and
                quarantines them directly to Sequaint Labs Trust &amp; Safety so grieving families do not have to review
                them.
              </p>
              <p>
                Platform moderators may remove harmful content immediately, place sites under a{" "}
                <strong>Dispute Hold</strong>{" "}during next-of-kin verification, or suspend accounts without prior notice
                when safety or policy risk is identified. All moderation actions are recorded with reason codes and
                timestamps.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Notice-and-action &amp; reporting concerns (EU DSA)</h2>
              <p>
                Anyone — whether signed in or visiting publicly — can report harmful, inaccurate, or unlawful content at
                any time:
              </p>
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  <strong>In-app reporting:</strong>{" "}Use the discreet <em>Report a concern</em>{" "}link in the footer of
                  any memorial or platform page. Reports persist directly in our first-party Trust &amp; Safety queue
                  regardless of cookie consent choices.
                </li>
                <li>
                  <strong>Urgent safety &amp; living-person takedowns:</strong>{" "}
                  <a href="mailto:trust@ourechoes.org" className="underline">
                    trust@ourechoes.org
                  </a>
                </li>
                <li>
                  <strong>Copyright, DMCA &amp; formal legal notices:</strong>{" "}
                  <a href="mailto:legal@ourechoes.org" className="underline">
                    legal@ourechoes.org
                  </a>
                </li>
                <li>
                  <strong>Privacy &amp; GDPR requests:</strong>{" "}
                  <a href="mailto:privacy@ourechoes.org" className="underline">
                    privacy@ourechoes.org
                  </a>
                </li>
              </ul>
              <p>
                Where a reporter provides an email address, Sequaint Labs acknowledges receipt and communicates
                reasoned moderation decisions in accordance with EU Digital Services Act (DSA) notice-and-action
                principles.
              </p>
            </section>

            <p className="text-xs">Last updated: 24 November 2026</p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
