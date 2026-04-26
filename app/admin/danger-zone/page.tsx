import { redirect } from "next/navigation"
import { AlertTriangle } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { getPlatformRolesForUser, getSiteRolesForUser } from "@/lib/authz/memberships"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { memorialDisplayName } from "@/lib/site-display/memorial-display-name"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { DangerZoneClient } from "./danger-zone-client"

export const dynamic = "force-dynamic"

type Props = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}

export default async function DangerZonePage({ searchParams }: Props) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect("/auth/login?redirect=/admin/danger-zone")
  }

  const resolved = await resolveCurrentSite(searchParams)
  if (!resolved.site) {
    redirect("/admin")
  }
  const site = resolved.site

  const [platformRoles, memorialRoles] = await Promise.all([
    getPlatformRolesForUser(supabase, user.id),
    getSiteRolesForUser(supabase, user.id, site.id),
  ])
  const isPlatformAdmin = platformRoles.length > 0
  const isOwner = memorialRoles.includes("memorial_owner")
  const isAdmin = memorialRoles.includes("memorial_admin")
  if (!isPlatformAdmin && !isOwner && !isAdmin) {
    redirect("/admin")
  }

  const admin = createAdminClient()
  const safeCount = async (table: string) => {
    try {
      const { count } = await admin
        .from(table)
        .select("id", { count: "exact", head: true })
        .eq("site_id", site.id)
      return count ?? 0
    } catch {
      return 0
    }
  }
  const [media, messages, members, basics] = await Promise.all([
    safeCount("media"),
    safeCount("messages"),
    safeCount("site_memberships"),
    getMemorialBasics(site.id),
  ])
  const memorialName = memorialDisplayName({
    memorialName: basics.memorialName,
    fallbackSiteName: site.name,
    slug: site.slug,
  })

  return (
    <div className="space-y-6">
      <div className="pl-12 md:pl-0">
        <h1 className="flex items-center gap-2 text-2xl md:text-3xl font-semibold text-destructive">
          <AlertTriangle className="h-6 w-6" />
          Danger zone
        </h1>
        <p className="text-muted-foreground">
          Export everything you have here, or permanently delete this memorial. Destructive actions are
          recorded in the activity log.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{memorialName}</CardTitle>
          <CardDescription>
            {media} media · {messages} messages · {members} member{members === 1 ? "" : "s"}
          </CardDescription>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground">
          Exports include your manifest, NDJSON snapshots of every site-scoped table, and the original media
          files in a <code>media/</code> folder. Download links expire after 1 hour.
        </CardContent>
      </Card>

      <DangerZoneClient
        site={{
          id: site.id,
          slug: site.slug,
          name: memorialName,
          deletedAt: site.deleted_at,
          scheduledPurgeAt: site.scheduled_purge_at,
        }}
        canDelete={isOwner || isPlatformAdmin}
        counts={{ media, messages, members }}
      />
    </div>
  )
}
