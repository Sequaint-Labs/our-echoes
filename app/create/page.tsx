import Link from "next/link"
import { Card, CardContent } from "@/components/ui/card"
import { parseCreateMemorialDraftFromSearchParams } from "@/lib/create-flow/intake-draft"
import { getOriginStoryContent } from "@/lib/origin-story/content"
import { shouldRenderOriginSurface } from "@/lib/origin-story/visibility.mjs"
import { createClient } from "@/lib/supabase/server"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import { CreateSiteForm } from "./create-site-form"
import { PreAuthCreateIntake } from "./pre-auth-intake"

export const metadata = {
  title: "Create Memorial Site | Our Echoes",
  description: "Create a new memorial site with a starter template and editable sample content.",
}

export default async function CreateSitePage(props: PageProps<"/create">) {
  const searchParams = await props.searchParams
  const draft = parseCreateMemorialDraftFromSearchParams(searchParams)
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const siteContext = await resolveCurrentSite(searchParams)
  const originStory = await getOriginStoryContent(siteContext.site?.id ?? null)
  const siteQuery = siteContext.site ? `?site=${encodeURIComponent(siteContext.site.slug)}` : ""

  return (
    <div className="py-10 md:py-14">
      <div className="container mx-auto px-4">
        <div className="mx-auto mb-8 max-w-2xl text-center">
          <h1 className="text-3xl font-semibold text-primary md:text-4xl">Start a Memorial Site</h1>
          <p className="mt-2 text-muted-foreground">
            Phase 4 starter flow: create a site, seed sample content, and open direct admin edit/upload paths.
          </p>
        </div>
        {shouldRenderOriginSurface(originStory.createVisibility) ? (
          <Card className="mx-auto mb-6 max-w-2xl border-gold/20">
            <CardContent className="pt-6 text-sm text-muted-foreground">
              {originStory.lightReference}{" "}
              <Link href={`/our-story${siteQuery}`} className="font-medium text-primary underline underline-offset-4">
                Read Our Story
              </Link>
            </CardContent>
          </Card>
        ) : null}
        {user ? <CreateSiteForm initialDraft={draft} /> : <PreAuthCreateIntake initialDraft={draft} />}
      </div>
    </div>
  )
}
