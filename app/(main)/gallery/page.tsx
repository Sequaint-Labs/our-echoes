import { Suspense } from "react"
import { cookies } from "next/headers"
import Link from "next/link"
import { createClient } from "@/lib/supabase/server"
import { GalleryGrid } from "@/components/gallery/gallery-grid"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"
import { Plus, MessageSquare } from "lucide-react"
import { getMultipleHeartData } from "@/app/actions/hearts"
import { getPlatformRolesForUser, getSiteRolesForUser } from "@/lib/authz/memberships"
import { canManagePlatform } from "@/lib/authz/roles"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import {
  isVisitorPreviewForSite,
  PREVIEW_VISITOR_COOKIE_NAME,
} from "@/lib/tenancy/preview-cookie"

export const metadata = {
  title: "Photo Gallery",
  description: "Browse photos and videos shared in memory",
}

type GalleryMediaItem = {
  id: string
  file_url: string
  thumbnail_url: string | null
  description: string | null
  media_type: "photo" | "video"
  visibility: "public" | "family_only"
  created_at: string
  photo_date: string | null
  location: string | null
  is_date_approximate: boolean | null
  profiles: { full_name: string | null } | null
}

async function getMedia(siteId: string | null, canViewFamily: boolean = false) {
  const supabase = await createClient()

  let query = supabase
    .from("media")
    .select(`
      id,
      file_url,
      thumbnail_url,
      description,
      media_type,
      visibility,
      created_at,
      photo_date,
      location,
      is_date_approximate,
      profiles(full_name)
    `)
    .eq("status", "approved")
    .order("created_at", { ascending: false })

  if (canViewFamily) {
    query = query.in("visibility", ["public", "family_only"])
  } else {
    query = query.eq("visibility", "public")
  }

  if (siteId) {
    query = query.eq("site_id", siteId)
  }

  const { data } = await query

  return (data || []).map((item) => {
    const rawProfile = item.profiles
    const profile = Array.isArray(rawProfile) ? rawProfile[0] || null : rawProfile

    return {
      ...item,
      profiles: profile ? { full_name: profile.full_name } : null,
    }
  }) as GalleryMediaItem[]
}

async function canViewFamilyContent(siteId: string | null) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  if (!user) return false
  const [platformRoles, siteRoles] = await Promise.all([
    getPlatformRolesForUser(supabase, user.id),
    siteId ? getSiteRolesForUser(supabase, user.id, siteId) : Promise.resolve([]),
  ])
  return canManagePlatform(platformRoles) || siteRoles.length > 0
}

async function getMediaCommentCounts(mediaIds: string[], siteId: string | null) {
  if (mediaIds.length === 0) return {}

  const supabase = await createClient()
  let query = supabase
    .from("comments")
    .select("content_id")
    .eq("content_type", "media")
    .eq("status", "approved")
    .in("content_id", mediaIds)
  if (siteId) {
    query = query.eq("site_id", siteId)
  }
  const { data, error } = await query

  if (error) {
    console.error("[Gallery] Failed to fetch media comment counts:", error)
    return {}
  }

  return (data || []).reduce<Record<string, number>>((acc, row) => {
    const contentId = row.content_id
    if (typeof contentId !== "string") return acc
    acc[contentId] = (acc[contentId] || 0) + 1
    return acc
  }, {})
}

export default async function GalleryPage({
  searchParams,
}: {
  searchParams: Promise<{ item?: string; site?: string }>
}) {
  const params = await searchParams
  const siteContext = await resolveCurrentSite(params)
  const siteId = siteContext.site?.id ?? null
  const siteQuery = siteContext.site ? `?site=${siteContext.site.slug}` : ""
  const cookieStore = await cookies()
  const isVisitorPreview = isVisitorPreviewForSite(
    cookieStore.get(PREVIEW_VISITOR_COOKIE_NAME)?.value,
    siteContext.site?.slug,
  )

  const canViewFamily = isVisitorPreview ? false : await canViewFamilyContent(siteId)

  const media = await getMedia(siteId, canViewFamily)
  
  // Fetch heart data for all media items
  const mediaIds = media.map((m) => m.id)
  const [heartData, commentCounts] = await Promise.all([
    getMultipleHeartData("media", mediaIds),
    getMediaCommentCounts(mediaIds, siteId),
  ])

  return (
    <div className="py-8 md:py-12">
      <div className="container mx-auto px-4">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl md:text-4xl font-semibold text-primary mb-2">
            Photo Gallery
          </h1>
          <p className="text-muted-foreground max-w-2xl mx-auto mb-4">
            A collection of cherished moments and memories shared by friends and family
          </p>
          <div className="flex flex-row gap-3 justify-center">
            <Button asChild>
              <Link href={`/contribute${siteQuery}`}>
                <Plus className="w-4 h-4 mr-2" />
                Share a Memory
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/messages${siteQuery}`}>
                <MessageSquare className="w-4 h-4 mr-2" />
                View Messages
              </Link>
            </Button>
          </div>
        </div>

        {/* Viewing indicator for family members */}
        {canViewFamily && (
          <p className="text-sm text-hydrangea-dark bg-hydrangea-light/30 rounded-lg px-4 py-2 mb-6 text-center max-w-full">
            You are viewing family and public content
          </p>
        )}
        
        {/* Gallery Grid */}
        <Suspense fallback={<GalleryGridSkeleton />}>
          <GalleryGrid
            media={media}
            initialItem={params.item}
            canViewFamily={canViewFamily}
            heartData={heartData}
            commentCounts={commentCounts}
          />
        </Suspense>
        
        {media.length === 0 && (
          <div className="text-center py-12">
            <p className="text-muted-foreground text-lg">
              No photos or videos have been shared yet.
            </p>
            <p className="text-sm text-muted-foreground/70 mt-2">
              Be the first to share a memory!
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

function GalleryGridSkeleton() {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
      {Array.from({ length: 12 }).map((_, i) => (
        <Skeleton key={i} className="aspect-square rounded-lg" />
      ))}
    </div>
  )
}
