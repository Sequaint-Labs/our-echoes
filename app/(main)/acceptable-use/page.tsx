import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export const metadata = {
  title: "Acceptable Use & Community Policy | OurEchoes.org",
  description: "Community standards and moderation rules for OurEchoes.org memorial spaces.",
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
                OurEchoes.org exists to preserve memory, support grieving families, and host respectful tribute content.
                Members and visitors must engage with dignity and compassion.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Prohibited behavior</h2>
              <p>You must not post, upload, or share content that includes:</p>
              <ul className="list-disc space-y-1 pl-5">
                <li>abuse, harassment, intimidation, hate speech, or threats;</li>
                <li>impersonation, fraud, or deliberate misinformation;</li>
                <li>illegal material or instructions to commit illegal acts;</li>
                <li>spam, promotional abuse, or disruptive automated activity;</li>
                <li>private personal data published without clear permission.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Moderation and enforcement</h2>
              <p>
                Abuse is not tolerated on this platform. Platform moderators may remove content immediately and may
                suspend accounts without prior notice when safety or policy risk is identified.
              </p>
              <p>
                Suspension actions are recorded with reason codes and timestamps. Repeated or severe violations may
                result in permanent account removal.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-foreground">Reporting concerns</h2>
              <p>
                If you encounter harmful content, report it through platform support channels as soon as possible.
                Include links or screenshots when available so moderation can act quickly.
              </p>
            </section>

            <p className="text-xs">Last updated: 26 April 2026</p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
