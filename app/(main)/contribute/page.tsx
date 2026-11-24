import Link from "next/link"
import { redirect } from "next/navigation"
import { Archive, Camera, MessageSquare } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { ContributeForm } from "@/components/contribute/contribute-form"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { hasMemorialManagementRole, hasPlatformManagementRole } from "@/lib/authz/memberships"
import { canSubmitPublicContribution } from "@/lib/privacy/site-access-core.mjs"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"

export const metadata = {
  title: "Share a Memory",
  description: "Share your photos, videos, and messages in memory",
}

type ContributePageProps = {
  searchParams?:
    | Promise<Record<string, string | string[] | undefined>>
    | Record<string, string | string[] | undefined>
}

async function isFamilyMemberOnSite(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  siteId: string | null,
): Promise<boolean> {
  if (!siteId) return false
  const { data } = await supabase
    .from("site_memberships")
    .select("is_family")
    .eq("user_id", userId)
    .eq("site_id", siteId)
    .maybeSingle()
  return data?.is_family === true
}

export default async function ContributePage({ searchParams }: ContributePageProps) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const siteContext = await resolveCurrentSite(searchParams)

  if (!user) {
    redirect("/auth/login?redirect=/contribute")
  }

  const site = siteContext.site
  const siteQuery = site ? `?site=${encodeURIComponent(site.slug)}` : ""

  if (site?.contributions_closed) {
    const [isPlatformAdmin, isMemorialAdmin, isFamily] = await Promise.all([
      hasPlatformManagementRole(supabase, user.id),
      hasMemorialManagementRole(supabase, user.id, site.id),
      isFamilyMemberOnSite(supabase, user.id, site.id),
    ])

    const contributionAccess = canSubmitPublicContribution({
      site,
      isPlatformAdmin,
      isMemorialAdmin,
      isFamily,
    })

    if (!contributionAccess.allowed) {
      return (
        <div className="py-10 md:py-16">
          <div className="container mx-auto max-w-xl px-4">
            <Card className="border-gold/30 text-center">
              <CardHeader className="space-y-2">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-secondary/70 text-primary">
                  <Archive className="h-5 w-5" />
                </div>
                <CardTitle className="text-2xl text-primary">
                  This memorial is now in archive mode
                </CardTitle>
                <CardDescription className="text-sm leading-relaxed">
                  New public submissions have been gently closed by the family so this memorial can
                  remain a calm, lasting archive. All published photos, videos, and tributes remain
                  open to explore.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-center gap-3">
                <Button asChild variant="default">
                  <Link href={`/gallery${siteQuery}`}>
                    <Camera className="mr-2 h-4 w-4" />
                    View Gallery
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href={`/messages${siteQuery}`}>
                    <MessageSquare className="mr-2 h-4 w-4" />
                    Read Messages
                  </Link>
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      )
    }
  }

  const basics = await getMemorialBasics(site?.id ?? null)
  const personName = (basics.memorialName ?? site?.name ?? "").trim()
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
          <h1 className="mb-2 text-3xl font-semibold text-primary md:text-4xl">
            Share a Memory
          </h1>
          <p className="mx-auto max-w-2xl text-muted-foreground">
            Help us celebrate {possessive} life by sharing your photos, videos, and stories
          </p>
          {site ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Site context: <span className="font-medium">{site.name}</span> (
              <span className="font-mono">{site.slug}</span>)
            </p>
          ) : (
            <p className="mt-2 text-xs text-destructive">
              Site context could not be resolved. Run migrations before submitting content.
            </p>
          )}
        </div>

        <ContributeForm
          userId={user.id}
          siteId={site?.id ?? null}
          siteSlug={site?.slug ?? siteContext.requestedSlug ?? undefined}
        />
      </div>
    </div>
  )
}
