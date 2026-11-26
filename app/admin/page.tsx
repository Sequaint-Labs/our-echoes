import { createClient } from "@/lib/supabase/server"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import Link from "next/link"
import { Image, MessageSquare, MessageCircle, Users, Clock, ArrowRight, AlertCircle, WandSparkles } from "lucide-react"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { memorialDisplayName } from "@/lib/site-display/memorial-display-name"
import { computeSiteCompleteness } from "@/lib/site-health/completeness"
import { createAdminClient } from "@/lib/supabase/admin"
import { GettingReadyChecklist } from "@/components/admin/getting-ready-checklist"
import { getAuthorDisplayName } from "@/lib/users/display-name"

type ProfileRelation = { full_name: string | null } | Array<{ full_name: string | null }> | null

type RecentMediaItem = {
  id: string
  created_at: string
  profiles: ProfileRelation
}

type RecentMessageItem = {
  id: string
  title: string
  created_at: string
  profiles: ProfileRelation
}

function profileName(profiles: ProfileRelation): string {
  const profile = Array.isArray(profiles) ? profiles[0] ?? null : profiles
  return getAuthorDisplayName(profile)
}

async function getDashboardStats(siteId: string | null) {
  const supabase = await createClient()
  
  const pendingMediaQuery = supabase
    .from("media")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending")
  const pendingMessagesQuery = supabase
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending")
  const pendingCommentsQuery = supabase
    .from("comments")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending")
  const approvedMediaQuery = supabase
    .from("media")
    .select("id", { count: "exact", head: true })
    .eq("status", "approved")
  const approvedMessagesQuery = supabase
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("status", "approved")

  if (siteId) {
    pendingMediaQuery.eq("site_id", siteId)
    pendingMessagesQuery.eq("site_id", siteId)
    pendingCommentsQuery.eq("site_id", siteId)
    approvedMediaQuery.eq("site_id", siteId)
    approvedMessagesQuery.eq("site_id", siteId)
  }

  const [
    pendingMedia,
    pendingMessages,
    pendingComments,
    totalUsers,
    approvedMedia,
    approvedMessages,
  ] = await Promise.all([
    pendingMediaQuery,
    pendingMessagesQuery,
    pendingCommentsQuery,
    siteId
      ? supabase.from("site_memberships").select("user_id", { count: "exact", head: true }).eq("site_id", siteId)
      : supabase.from("profiles").select("id", { count: "exact", head: true }),
    approvedMediaQuery,
    approvedMessagesQuery,
  ])

  return {
    pendingMedia: pendingMedia.count || 0,
    pendingMessages: pendingMessages.count || 0,
    pendingComments: pendingComments.count || 0,
    totalUsers: totalUsers.count || 0,
    approvedMedia: approvedMedia.count || 0,
    approvedMessages: approvedMessages.count || 0,
  }
}

async function getRecentActivity(siteId: string | null) {
  const supabase = await createClient()
  
  // Get recent pending items
  let recentMediaQuery = supabase
    .from("media")
    .select("id, created_at, profiles(full_name)")
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(5)
  let recentMessagesQuery = supabase
    .from("messages")
    .select("id, title, created_at, profiles(full_name)")
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(5)

  if (siteId) {
    recentMediaQuery = recentMediaQuery.eq("site_id", siteId)
    recentMessagesQuery = recentMessagesQuery.eq("site_id", siteId)
  }

  const [recentMedia, recentMessages] = await Promise.all([
    recentMediaQuery,
    recentMessagesQuery,
  ])

  return {
    recentMedia: (recentMedia.data || []).map((item): RecentMediaItem => ({
      id: item.id,
      created_at: item.created_at,
      profiles: item.profiles as ProfileRelation,
    })),
    recentMessages: (recentMessages.data || []).map((item): RecentMessageItem => ({
      id: item.id,
      title: item.title,
      created_at: item.created_at,
      profiles: item.profiles as ProfileRelation,
    })),
  }
}

type AdminDashboardPageProps = {
  searchParams?: Record<string, string | string[] | undefined>
}

export default async function AdminDashboardPage({ searchParams }: AdminDashboardPageProps) {
  const siteContext = await resolveCurrentSite(searchParams)
  const siteId = siteContext.site?.id ?? null
  const siteQuery = siteContext.site ? `?site=${siteContext.site.slug}` : ""
  const [stats, activity, memorialBasics, completeness] = await Promise.all([
    getDashboardStats(siteId),
    getRecentActivity(siteId),
    siteId ? getMemorialBasics(siteId) : Promise.resolve(null),
    siteId ? computeSiteCompleteness(siteId, createAdminClient()) : Promise.resolve(null),
  ])
  const memorialName = siteContext.site
    ? memorialDisplayName({
        memorialName: memorialBasics?.memorialName ?? null,
        fallbackSiteName: siteContext.site.name,
        slug: siteContext.site.slug,
      })
    : null
  
  const totalPending = stats.pendingMedia + stats.pendingMessages + stats.pendingComments

  return (
    <div>
      <div className="mb-8 pl-12 md:pl-0">
        <h1 className="text-2xl md:text-3xl font-semibold text-primary">Dashboard</h1>
        {siteContext.site ? (
          <>
            <p className="text-muted-foreground">
              Memorial: <span className="font-medium">{memorialName}</span>
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Host: <span className="font-mono">{siteContext.site.slug}.OurEchoes.org</span>
            </p>
          </>
        ) : (
          <p className="text-muted-foreground">Platform overview - aggregate counts across all memorial sites.</p>
        )}
      </div>

      {/* Getting Ready checklist for site admins */}
      {siteContext.site && completeness ? (
        <div className="mb-6">
          <GettingReadyChecklist
            completeness={completeness}
            siteSlug={siteContext.site.slug}
            compact
          />
        </div>
      ) : null}

      {/* Alert for pending items */}
      {totalPending > 0 && (
        <Card className="mb-6 border-yellow-200 bg-yellow-50">
          <CardContent className="flex items-center gap-4 p-4">
            <AlertCircle className="w-6 h-6 text-yellow-600" />
            <div className="flex-1">
              <p className="font-medium text-yellow-800">
                {totalPending} item{totalPending !== 1 ? "s" : ""} awaiting review
              </p>
              <p className="text-sm text-yellow-700">
                {stats.pendingMedia} media, {stats.pendingMessages} messages, {stats.pendingComments} comments
              </p>
            </div>
            <Button asChild variant="outline" className="border-yellow-300 hover:bg-yellow-100">
              <Link href={`/admin/moderation${siteQuery}`}>Review Now</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-2">
              <Image className="w-4 h-4" />
              Pending Media
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-primary">{stats.pendingMedia}</p>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4" />
              Pending Messages
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-primary">{stats.pendingMessages}</p>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-2">
              <MessageCircle className="w-4 h-4" />
              Pending Comments
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-primary">{stats.pendingComments}</p>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-2">
              <Users className="w-4 h-4" />
              Total Members
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-primary">{stats.totalUsers}</p>
          </CardContent>
        </Card>
      </div>

      {/* Quick Stats */}
      <div className="grid md:grid-cols-2 gap-4 mb-8">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Approved Content</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Photos & Videos</span>
                <span className="font-medium">{stats.approvedMedia}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Messages</span>
                <span className="font-medium">{stats.approvedMessages}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Quick Actions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <Button asChild variant="outline" className="w-full justify-between">
              <Link href={`/admin/timeline${siteQuery}`}>
                <span className="flex items-center gap-2">
                  <Clock className="w-4 h-4" />
                  Manage Timeline
                </span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full justify-between">
              <Link href={`/admin/members${siteQuery}`}>
                <span className="flex items-center gap-2">
                  <Users className="w-4 h-4" />
                  Manage Members
                </span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full justify-between">
              <Link href={`/admin/site-setup${siteQuery}`}>
                <span className="flex items-center gap-2">
                  <WandSparkles className="w-4 h-4" />
                  Memorial Setup
                </span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Recent Pending Items */}
      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Recent Pending Media</CardTitle>
          </CardHeader>
          <CardContent>
            {activity.recentMedia.length === 0 ? (
              <p className="text-sm text-muted-foreground">No pending media</p>
            ) : (
              <div className="space-y-3">
                {activity.recentMedia.map((item) => (
                  <div key={item.id} className="flex justify-between items-center text-sm">
                    <span className="text-muted-foreground">
                      {profileName(item.profiles)}
                    </span>
                    <span className="text-xs text-muted-foreground/70">
                      {new Date(item.created_at).toLocaleDateString("en-GB")}
                    </span>
                  </div>
                ))}
                <Button asChild variant="link" className="px-0">
                  <Link href={`/admin/media${siteQuery}`}>View all</Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Recent Pending Messages</CardTitle>
          </CardHeader>
          <CardContent>
            {activity.recentMessages.length === 0 ? (
              <p className="text-sm text-muted-foreground">No pending messages</p>
            ) : (
              <div className="space-y-3">
                {activity.recentMessages.map((item) => (
                  <div key={item.id} className="flex justify-between items-center text-sm">
                    <span className="truncate flex-1 mr-2">{item.title}</span>
                    <span className="text-xs text-muted-foreground/70 shrink-0">
                      {profileName(item.profiles)}
                    </span>
                  </div>
                ))}
                <Button asChild variant="link" className="px-0">
                  <Link href={`/admin/messages${siteQuery}`}>View all</Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
