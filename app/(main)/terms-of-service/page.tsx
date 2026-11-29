import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export const metadata = {
  title: "Terms of Service | OurEchoes.org",
  description: "Terms governing access to and use of the OurEchoes.org memorial platform operated by Sequaint Labs.",
}

export default function TermsOfServicePage() {
  return (
    <div className="py-8 md:py-12">
      <div className="container mx-auto max-w-4xl px-4">
        <Card className="border-gold/30">
          <CardHeader>
            <CardTitle className="text-3xl text-primary md:text-4xl">Terms of Service</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6 text-sm leading-relaxed text-muted-foreground md:text-base">
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Operator and acceptance of terms</h2>
              <p>
                OurEchoes.org is operated by <strong>Sequaint Labs</strong>. By creating an account, creating or
                administering a memorial site, posting content, or visiting OurEchoes.org, you agree to these Terms of
                Service, the Acceptable Use &amp; Community Policy, and our Privacy Policy.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Account responsibilities &amp; authority</h2>
              <p>
                You are responsible for content and activity under your account. When creating a memorial site, you
                represent that the memorial is for a deceased person and that you are acting respectfully and with good-faith
                family or community standing. Creating fake memorials or memorials for living individuals is strictly
                prohibited and subject to immediate removal.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Memorial stewardship &amp; Dispute Hold</h2>
              <p>
                The account that creates a memorial serves as its <strong>Primary Steward</strong>{" "}and is protected from
                removal or demotion by invited co-admins. Primary Stewards may designate a <strong>Backup Steward</strong>{" "}
                email for continuity and succession.
              </p>
              <p>
                If a good-faith stewardship disagreement or next-of-kin claim arises, Sequaint Labs Trust &amp; Safety
                may place a memorial under a <strong>Dispute Hold (Freeze Edits)</strong>{" "}while ownership or family
                authorization is verified. During a Dispute Hold, previously approved memories remain preserved online
                while destructive edits, member removals, unpublishing, deletion, and privacy setting changes are frozen.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Content and moderation</h2>
              <p>
                You retain ownership of the memories, photos, videos, and messages you submit, while granting Sequaint
                Labs a worldwide, non-exclusive license to host, process, optimize thumbnails, and display that content in
                accordance with the memorial&apos;s visibility settings (Public, Unlisted, Passcode-Protected, or Invited
                Members Only) and family-only access rules.
              </p>
              <p>
                Abuse is not tolerated. Automated safety screening (Moderation Shield) and platform moderators may
                quarantine, remove, or restrict content and suspend accounts immediately for harassment, scams, spam,
                illegal content, or policy violations.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Governing law &amp; jurisdiction</h2>
              <p>
                These terms are governed by EU-aligned principles and the applicable laws of the jurisdiction in which
                Sequaint Labs operates, without prejudice to any mandatory consumer protection rights available to users
                in their country of residence in the European Economic Area or elsewhere.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Service changes &amp; limitation of liability</h2>
              <p>
                We may update platform features, storage quotas, moderation safeguards, and these policies as
                OurEchoes.org evolves. To the extent permitted by law, the service is provided on an &quot;as
                available&quot; basis and Sequaint Labs is not liable for indirect or consequential damages.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Legal, copyright &amp; trust contacts</h2>
              <ul className="list-disc space-y-1 pl-5">
                <li>
                  <strong>Legal, DMCA &amp; Copyright Notices:</strong>{" "}
                  <a href="mailto:legal@ourechoes.org" className="underline">
                    legal@ourechoes.org
                  </a>
                </li>
                <li>
                  <strong>Stewardship Disputes &amp; Trust &amp; Safety:</strong>{" "}
                  <a href="mailto:trust@ourechoes.org" className="underline">
                    trust@ourechoes.org
                  </a>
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
