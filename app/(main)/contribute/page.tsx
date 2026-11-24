import { createClient } from "@/lib/supabase/server"
import { ContributeForm } from "@/components/contribute/contribute-form"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"

export const metadata = {
  title: "Share a Memory",
  description: "Share your photos, videos, and messages in memory",
}

type ContributePageProps = {
  searchParams?: Record<string, string | string[] | undefined>
}

export default async function ContributePage({ searchParams }: ContributePageProps) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const siteContext = await resolveCurrentSite(searchParams)

  const basics = await getMemorialBasics(siteContext.site?.id ?? null)
  const personName = (basics.memorialName ?? siteContext.site?.name ?? "").trim()
  const firstName = personName.split(/\s+/)[0] || ""
  const possessive = firstName
    ? firstName.endsWith("s")
      ? `${firstName}'`
      : `${firstName}'s`
    : "their"

  return (
    <div className="py-8 md:py-12">
      <div className="container mx-auto px-4">
        <div className="mb-8 text-center">
          <h1 className="font-serif text-3xl font-medium text-primary md:text-4xl mb-2">
            Share a Memory
          </h1>
          <p className="mx-auto max-w-2xl text-muted-foreground">
            Help us celebrate {possessive} life by sharing your photos, videos, and stories
          </p>
          {!siteContext.site ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Open a family memorial link (for example <span className="font-mono">name.OurEchoes.org</span>) to share a
              memory on that specific memorial.
            </p>
          ) : null}
        </div>

        <ContributeForm
          userId={user?.id ?? null}
          siteId={siteContext.site?.id ?? null}
          siteSlug={siteContext.site?.slug ?? siteContext.requestedSlug ?? undefined}
        />
      </div>
    </div>
  )
}
