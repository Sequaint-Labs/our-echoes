import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export const metadata = {
  title: "Privacy Policy | Our Echoes",
  description: "EU-first privacy baseline for how Our Echoes collects, uses, and protects personal data.",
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
                Our Echoes applies a GDPR-aligned baseline by default. We process personal data only where there is a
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
              <h2 className="text-lg font-semibold text-foreground">Retention and access</h2>
              <p>
                We retain personal data only for as long as necessary for service delivery, legal compliance, dispute
                handling, and safeguarding obligations. Access is restricted by role and least-privilege principles.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Your rights</h2>
              <p>
                Depending on location, you may request access, correction, deletion, objection, restriction, and
                portability of your personal data. You may also request a review of moderation outcomes.
              </p>
            </section>

            <p className="text-xs">Last updated: 26 April 2026</p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
