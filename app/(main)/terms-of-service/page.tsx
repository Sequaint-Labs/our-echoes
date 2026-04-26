import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export const metadata = {
  title: "Terms of Service | OurEchoes.org",
  description: "Terms governing access to and use of the OurEchoes.org memorial platform.",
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
              <h2 className="text-lg font-semibold text-foreground">Acceptance of terms</h2>
              <p>
                By creating an account, posting content, or using OurEchoes.org, you agree to these terms and related
                policy documents, including the Acceptable Use &amp; Community Policy and Privacy Policy.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Account responsibilities</h2>
              <p>
                You are responsible for the content and activity under your account. You must provide accurate account
                information, keep credentials secure, and refrain from violating platform or legal requirements.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Content and moderation</h2>
              <p>
                You retain rights to your content, but grant OurEchoes.org the rights required to host, display, and
                process it for service operations, moderation, and safety enforcement.
              </p>
              <p>
                Abuse is not tolerated. We may remove content, restrict access, or suspend accounts immediately for
                abuse, harassment, illegal content, or material policy violations.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Service changes</h2>
              <p>
                We may update features, moderation controls, and policies as the platform evolves. Material policy
                changes are published on these pages with an updated date.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Limitation of liability</h2>
              <p>
                To the extent permitted by law, the service is provided on an &quot;as available&quot; basis. We do not
                guarantee uninterrupted access and are not liable for indirect or consequential damages.
              </p>
            </section>

            <p className="text-xs">Last updated: 26 April 2026</p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
