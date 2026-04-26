import { redirect } from "next/navigation"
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
  const { data: { user } } = await supabase.auth.getUser()
  const siteContext = await resolveCurrentSite(searchParams)

  if (!user) {
    redirect("/auth/login?redirect=/contribute")
  }

  const basics = await getMemorialBasics(siteContext.site?.id ?? null)
  const personName = (basics.memorialName ?? siteContext.site?.name ?? "").trim()
  const firstName = personName.split(/\s+/)[0] || ""
  const possessive = firstName
    ? firstName.endsWith("s") ? `${firstName}'` : `${firstName}'s`
    : "their"

  return (
    <div className="py-8 md:py-12">
      <div className="container mx-auto px-4">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl md:text-4xl font-semibold text-primary mb-2">
            Share a Memory
          </h1>
          <p className="text-muted-foreground max-w-2xl mx-auto">
            Help us celebrate {possessive} life by sharing your photos, videos, and stories
          </p>
          {siteContext.site ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Site context: <span className="font-medium">{siteContext.site.name}</span> (
              <span className="font-mono">{siteContext.site.slug}</span>)
            </p>
          ) : (
            <p className="mt-2 text-xs text-destructive">
              Site context could not be resolved. Run migrations before submitting content.
            </p>
          )}
        </div>
        
        {/* Form */}
        <ContributeForm
          userId={user.id}
          siteId={siteContext.site?.id ?? null}
          siteSlug={siteContext.site?.slug ?? siteContext.requestedSlug ?? undefined}
        />
      </div>
    </div>
  )
}
