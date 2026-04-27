import { redirect } from "next/navigation"

export const dynamic = "force-dynamic"

export default async function HomepageSettingsRedirect({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = (await searchParams) ?? {}
  const siteRaw = params.site
  const site = Array.isArray(siteRaw) ? siteRaw[0] : siteRaw
  const target = site
    ? `/admin/site-settings?site=${encodeURIComponent(site)}`
    : "/admin/site-settings"
  redirect(target)
}
