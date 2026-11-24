import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { MyContributionsList } from "@/components/contributions/my-contributions-list"
import { Button } from "@/components/ui/button"
import Link from "next/link"
import { Plus } from "lucide-react"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import { signFamilyOnlyMediaItems } from "@/lib/authz/family-media-urls"

export const metadata = {
  title: "My Contributions",
  description: "View and manage your contributions to this memorial",
}

async function getUserContributions(userId: string, siteId: string | null) {
  const supabase = await createClient()
  
  const mediaQuery = supabase
    .from("media")
    .select("id, file_url, thumbnail_url, title, description, media_type, status, visibility, rejection_reason, created_at, location, photo_date, is_date_approximate")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })

  const messageQuery = supabase
    .from("messages")
    .select("id, title, content, status, visibility, rejection_reason, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })

  if (siteId) {
    mediaQuery.eq("site_id", siteId)
    messageQuery.eq("site_id", siteId)
  }

  const [mediaResult, messagesResult] = await Promise.all([
    mediaQuery,
    messageQuery,
  ])

  const signedMedia = await signFamilyOnlyMediaItems(mediaResult.data || [], true)

  return {
    media: signedMedia,
    messages: messagesResult.data || [],
  }
}

type MyContributionsPageProps = {
  searchParams?: Record<string, string | string[] | undefined>
}

export default async function MyContributionsPage({ searchParams }: MyContributionsPageProps) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const siteContext = await resolveCurrentSite(searchParams)

  if (!user) {
    redirect("/auth/login?redirect=/my-contributions")
  }

  const { media, messages } = await getUserContributions(user.id, siteContext.site?.id ?? null)

  return (
    <div className="py-8 md:py-12">
      <div className="container mx-auto px-4">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
          <div className="text-center md:text-left">
            <h1 className="text-3xl md:text-4xl font-semibold text-primary mb-2">
              My Contributions
            </h1>
            <p className="text-muted-foreground">
              View and manage your photos, videos, and messages
            </p>
            {siteContext.site ? (
              <p className="mt-1 text-xs text-muted-foreground">
                Site scope: <span className="font-medium">{siteContext.site.name}</span>
              </p>
            ) : null}
          </div>
          <Button asChild className="bg-primary hover:bg-primary/90">
            <Link href={siteContext.site ? `/contribute?site=${siteContext.site.slug}` : "/contribute"}>
              <Plus className="w-4 h-4 mr-2" />
              Add New
            </Link>
          </Button>
        </div>
        
        {/* Contributions List */}
        <MyContributionsList
          media={media}
          messages={messages}
          siteId={siteContext.site?.id ?? null}
          siteSlug={siteContext.site?.slug ?? null}
        />
      </div>
    </div>
  )
}
