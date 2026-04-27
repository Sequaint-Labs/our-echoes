import Link from "next/link"
import { redirect } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { hasPlatformManagementRole } from "@/lib/authz/memberships"
import { formatBytes, normalizeDateRangeDays } from "@/lib/reporting/media-usage.mjs"
import { getMediaReportingSnapshot } from "@/lib/reporting/media-reporting"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"

type MediaReportingPageProps = {
  searchParams?: Record<string, string | string[] | undefined>
}

function parseDays(searchParams: MediaReportingPageProps["searchParams"]): number {
  const value = Array.isArray(searchParams?.days) ? searchParams?.days[0] : searchParams?.days
  return normalizeDateRangeDays(value, 30)
}

export default async function MediaReportingPage({ searchParams }: MediaReportingPageProps) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect("/auth/login?redirect=/platform-admin/reporting/media")
  }

  const canManagePlatform = await hasPlatformManagementRole(supabase, user.id)
  if (!canManagePlatform) {
    redirect("/admin")
  }

  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
  } catch {
    return (
      <div className="space-y-6">
        <div className="pl-12 md:pl-0">
          <h1 className="text-3xl font-semibold text-primary">Media Reporting</h1>
          <p className="text-muted-foreground">Service-role credentials are required for platform reporting.</p>
        </div>
      </div>
    )
  }

  const days = parseDays(searchParams)
  const reporting = await getMediaReportingSnapshot(admin, days)
  const summary = reporting.snapshot

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 pl-12 md:pl-0 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-primary">Media Usage Reporting</h1>
          <p className="text-muted-foreground">
            Phase-now reporting for uploads, storage, and failures across sites (last {reporting.days} days).
          </p>
          {reporting.source === "legacy_fallback" ? (
            <p className="mt-1 text-xs text-muted-foreground">
              Running in compatibility mode until `media_usage_daily` migration is applied.
            </p>
          ) : null}
        </div>
        <div className="flex gap-2">
          <Button asChild variant={days === 7 ? "default" : "outline"} size="sm">
            <Link href="/platform-admin/reporting/media?days=7">7d</Link>
          </Button>
          <Button asChild variant={days === 30 ? "default" : "outline"} size="sm">
            <Link href="/platform-admin/reporting/media?days=30">30d</Link>
          </Button>
          <Button asChild variant={days === 90 ? "default" : "outline"} size="sm">
            <Link href="/platform-admin/reporting/media?days=90">90d</Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total uploads</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold text-primary">{summary.totals.totalUploads}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Photo uploads</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold text-primary">{summary.totals.photoUploads}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Video uploads</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold text-primary">{summary.totals.videoUploads}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total storage</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold text-primary">{formatBytes(summary.totals.storageBytes)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Upload failures</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold text-destructive">{summary.totals.failedUploads}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Per-site media usage</CardTitle>
          <CardDescription>
            Upload and failure counts by memorial site for platform-level moderation and capacity planning.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {summary.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No site usage available for the selected range.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="px-2 py-2 font-medium">Site</th>
                    <th className="px-2 py-2 font-medium">Photos</th>
                    <th className="px-2 py-2 font-medium">Videos</th>
                    <th className="px-2 py-2 font-medium">Total</th>
                    <th className="px-2 py-2 font-medium">Storage</th>
                    <th className="px-2 py-2 font-medium">Failures</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.rows.map((row) => (
                    <tr key={row.siteId} className="border-b">
                      <td className="px-2 py-2">
                        <div className="font-medium">{row.siteName}</div>
                        <div className="text-xs text-muted-foreground">{row.siteSlug}.OurEchoes.org</div>
                      </td>
                      <td className="px-2 py-2">{row.photoUploads}</td>
                      <td className="px-2 py-2">{row.videoUploads}</td>
                      <td className="px-2 py-2">{row.totalUploads}</td>
                      <td className="px-2 py-2">{formatBytes(row.storageBytes)}</td>
                      <td className="px-2 py-2">{row.failedUploads}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Global trend snapshot</CardTitle>
            <CardDescription>Daily totals for uploads, storage, and failures.</CardDescription>
          </CardHeader>
          <CardContent>
            {summary.trends.length === 0 ? (
              <p className="text-sm text-muted-foreground">No trend data available in the selected range.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-muted-foreground">
                      <th className="px-2 py-2 font-medium">Date</th>
                      <th className="px-2 py-2 font-medium">Uploads</th>
                      <th className="px-2 py-2 font-medium">Storage</th>
                      <th className="px-2 py-2 font-medium">Failures</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.trends.map((trend) => (
                      <tr key={trend.usageDate} className="border-b">
                        <td className="px-2 py-2">{trend.usageDate}</td>
                        <td className="px-2 py-2">{trend.totalUploads}</td>
                        <td className="px-2 py-2">{formatBytes(trend.storageBytes)}</td>
                        <td className="px-2 py-2">{trend.failedUploads}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top outliers</CardTitle>
            <CardDescription>Highest upload volume, storage usage, and failures.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <h3 className="text-sm font-medium text-foreground">By storage</h3>
              <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                {summary.topOutliers.byStorageBytes.map((row) => (
                  <li key={`storage-${row.siteId}`}>
                    {row.siteName}: {formatBytes(row.storageBytes)}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-sm font-medium text-foreground">By failures</h3>
              <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                {summary.topOutliers.byFailedUploads.map((row) => (
                  <li key={`failures-${row.siteId}`}>
                    {row.siteName}: {row.failedUploads}
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
