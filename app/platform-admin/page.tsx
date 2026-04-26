import Link from "next/link"
import { ArrowRight, BarChart3, FileText, ShieldCheck, UserCog, UserX } from "lucide-react"
import { createAdminClient } from "@/lib/supabase/admin"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

export const dynamic = "force-dynamic"

async function getPlatformStats() {
  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
  } catch {
    return null
  }

  const [sites, profiles, platformMemberships, pendingMedia, pendingMessages] = await Promise.all([
    admin.from("sites").select("id", { count: "exact", head: true }),
    admin.from("profiles").select("id", { count: "exact", head: true }),
    admin.from("platform_memberships").select("user_id", { count: "exact", head: true }),
    admin.from("media").select("id", { count: "exact", head: true }).eq("status", "pending"),
    admin.from("messages").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ])

  return {
    sites: sites.count ?? 0,
    users: profiles.count ?? 0,
    platformAdmins: platformMemberships.count ?? 0,
    pendingMedia: pendingMedia.count ?? 0,
    pendingMessages: pendingMessages.count ?? 0,
  }
}

export default async function PlatformAdminDashboard() {
  const stats = await getPlatformStats()

  return (
    <div className="space-y-6">
      <div className="pl-12 md:pl-0">
        <h1 className="text-2xl md:text-3xl font-semibold text-primary">Platform Dashboard</h1>
        <p className="text-muted-foreground">
          OurEchoes.org platform overview &mdash; aggregate counts across every memorial site.
        </p>
      </div>

      {stats ? (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Memorial sites</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-primary">{stats.sites}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Users</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-primary">{stats.users}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Platform admins</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-primary">{stats.platformAdmins}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Pending media</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-primary">{stats.pendingMedia}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Pending messages</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-primary">{stats.pendingMessages}</p>
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            Service-role credentials are missing; aggregate counts unavailable.
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            Platform actions
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 md:grid-cols-2">
          <Button asChild variant="outline" className="w-full justify-between">
            <Link href="/platform-admin/users">
              <span className="flex items-center gap-2">
                <UserCog className="h-4 w-4" />
                Memorial Admins
              </span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button asChild variant="outline" className="w-full justify-between">
            <Link href="/platform-admin/moderation/accounts">
              <span className="flex items-center gap-2">
                <UserX className="h-4 w-4" />
                Account moderation
              </span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button asChild variant="outline" className="w-full justify-between">
            <Link href="/platform-admin/reporting/media">
              <span className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4" />
                Media reporting
              </span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button asChild variant="outline" className="w-full justify-between">
            <Link href="/platform-admin/logs">
              <span className="flex items-center gap-2">
                <FileText className="h-4 w-4" />
                Activity logs
              </span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
