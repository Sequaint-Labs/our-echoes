import Link from "next/link"
import { ModerationQueue } from "@/components/admin/moderation-queue"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { hasPlatformManagementRole } from "@/lib/authz/memberships"
import { createClient } from "@/lib/supabase/server"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"

export default async function ModerationPage() {
  const supabase = await createClient()
  const [
    {
      data: { user },
    },
    siteContext,
  ] = await Promise.all([supabase.auth.getUser(), resolveCurrentSite()])

  const canManagePlatform = user
    ? await hasPlatformManagementRole(supabase, user.id)
    : false
  const siteQuery = siteContext.site ? `?site=${encodeURIComponent(siteContext.site.slug)}` : ""

  return (
    <div className="space-y-6">
      <Card className="border-gold/30 bg-card">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg text-primary">
            {canManagePlatform ? "Moderation & Platform Safeguards" : "Gentle Guest Moderation"}
          </CardTitle>
          <CardDescription>
            {canManagePlatform
              ? "Review memorial submissions below, or jump to platform-wide operator tools."
              : "Memorial Admins and relatives marked as Family publish immediately. Contributions from guests arrive here first so you can review them calmly before they appear publicly."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/admin/members${siteQuery}`}>Manage Family &amp; Members</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/acceptable-use">Acceptable Use Policy</Link>
          </Button>
          {canManagePlatform && (
            <>
              <Button asChild variant="outline" size="sm">
                <Link href="/platform-admin/moderation/accounts">Account moderation queue</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/platform-admin/reporting/media">Media usage reporting</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/platform-admin/logs">Open moderation logs</Link>
              </Button>
            </>
          )}
        </CardContent>
      </Card>

      <ModerationQueue />
    </div>
  )
}
