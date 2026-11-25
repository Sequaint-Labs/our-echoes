import { cookies } from "next/headers"
import Link from "next/link"
import { createClient } from "@/lib/supabase/server"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { MessageCard } from "@/components/messages/message-card"
import { Plus, Camera } from "lucide-react"
import { getMultipleHeartData } from "@/app/actions/hearts"
import { getSiteRolesForUser, getPlatformRolesForUser } from "@/lib/authz/memberships"
import { canManagePlatform } from "@/lib/authz/roles"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import {
  isVisitorPreviewForSite,
  PREVIEW_VISITOR_COOKIE_NAME,
} from "@/lib/tenancy/preview-cookie"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"

type ProfileRelation = { full_name: string | null } | Array<{ full_name: string | null }> | null

const normalizeProfile = (
  profiles: ProfileRelation
): { full_name: string | null } | null => {
  const profile = Array.isArray(profiles) ? profiles[0] ?? null : profiles
  if (!profile) return null
  return { full_name: profile.full_name }
}

export const metadata = {
  title: "Messages & Tributes",
  description: "Read heartfelt messages and tributes shared in memory",
}

async function getMessages(siteId: string | null, canViewFamily: boolean = false) {
  const supabase = await createClient()
  
  let query = supabase
    .from("messages")
    .select(`
      id,
      title,
      content,
      visibility,
      created_at,
      user_id,
      profiles(full_name)
    `)
    .eq("status", "approved")
    .order("created_at", { ascending: false })
  
  // Filter visibility based on user's family status
  if (canViewFamily) {
    // Family members can see both public and family-only content
    query = query.in("visibility", ["public", "family_only"])
  } else {
    // Non-family can only see public content
    query = query.eq("visibility", "public")
  }

  if (siteId) {
    query = query.eq("site_id", siteId)
  }
  
  const { data } = await query
  return (data || []).map((message) => ({
    ...message,
    profiles: normalizeProfile(message.profiles as ProfileRelation),
  }))
}

async function getCommentCounts(messageIds: string[], siteId: string | null) {
  if (messageIds.length === 0) {
    return {} as Record<string, number>
  }

  const supabase = await createClient()
  let query = supabase
    .from("comments")
    .select("content_id")
    .eq("content_type", "message")
    .eq("status", "approved")
    .in("content_id", messageIds)
  if (siteId) {
    query = query.eq("site_id", siteId)
  }
  const { data } = await query

  return (data || []).reduce<Record<string, number>>((acc, row) => {
    acc[row.content_id] = (acc[row.content_id] || 0) + 1
    return acc
  }, {})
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

type MessagesPageProps = {
  searchParams?: Record<string, string | string[] | undefined>
}

export default async function MessagesPage({ searchParams }: MessagesPageProps) {
  const siteContext = await resolveCurrentSite(searchParams)
  const siteId = siteContext.site?.id ?? null
  const siteQuery = siteContext.site ? `?site=${siteContext.site.slug}` : ""
  const cookieStore = await cookies()
  const isVisitorPreview = isVisitorPreviewForSite(
    cookieStore.get(PREVIEW_VISITOR_COOKIE_NAME)?.value,
    siteContext.site?.slug,
  )
  const canViewFamily = isVisitorPreview ? false : await canViewFamilyContent(siteId)
  
  const messages = await getMessages(siteId, canViewFamily)
  const basics = await getMemorialBasics(siteId)
  const personName = (basics.memorialName ?? siteContext.site?.name ?? "").trim()
  const firstName = personName.split(/\s+/)[0] || ""
  
  // Fetch heart data for all messages
  const messageIds = messages.map((m) => m.id)
  const [heartData, commentCounts] = await Promise.all([
    getMultipleHeartData("message", messageIds),
    getCommentCounts(messageIds, siteId),
  ])

  return (
    <div className="py-8 md:py-12">
      <div className="container mx-auto px-4">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl md:text-4xl font-semibold text-primary mb-2">
            Messages &amp; Tributes
          </h1>
          <p className="text-muted-foreground max-w-2xl mx-auto mb-4">
            {firstName
              ? `Stories and notes shared in memory of ${firstName}`
              : "Stories and notes shared in memory"}
          </p>
          <div className="flex flex-row gap-3 justify-center">
            <Button asChild>
              <Link href={`/contribute${siteQuery}`}>
                <Plus className="w-4 h-4 mr-2" />
                Share a Memory
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/gallery${siteQuery}`}>
                <Camera className="w-4 h-4 mr-2" />
                View Gallery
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
        
        {/* Messages Grid */}
        {messages.length > 0 ? (
          <div className="grid md:grid-cols-2 gap-6 max-w-5xl mx-auto">
            {messages.map((message) => (
              <MessageCard 
                key={message.id} 
                message={message} 
                heartData={heartData[message.id] || { count: 0, hasHearted: false, users: [] }}
                commentCount={commentCounts[message.id] || 0}
              />
            ))}
          </div>
        ) : (
          <Card className="max-w-md mx-auto border-gold/20">
            <CardContent className="p-8 text-center">
              <p className="text-muted-foreground text-lg">
                No messages yet.
              </p>
              <p className="text-sm text-muted-foreground/75 mt-2">
                {firstName
                  ? `Share the first note or story for ${firstName} whenever you're ready.`
                  : "Share the first note or story whenever you're ready."}
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
