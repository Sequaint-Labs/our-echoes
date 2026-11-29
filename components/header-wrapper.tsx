import { cookies } from "next/headers"
import { hasPlatformManagementRole } from "@/lib/authz/memberships"
import { filterManageableMemorialSites, getAccessibleSitesForUser } from "@/lib/authz/user-sites"
import { createClient } from "@/lib/supabase/server"
import { HeaderClient, type AccessibleMemorialItem, type HeaderUserData } from "@/components/header-client"
import { memorialDisplayName } from "@/lib/site-display/memorial-display-name"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"
import { PREVIEW_VISITOR_COOKIE_NAME } from "@/lib/tenancy/preview-cookie"

export async function HeaderWrapper() {
  const supabase = await createClient()
  const siteContext = await resolveCurrentSite()
  const cookieStore = await cookies()
  const previewVisitor =
    Boolean(siteContext.site?.slug)
    && cookieStore.get(PREVIEW_VISITOR_COOKIE_NAME)?.value === siteContext.site?.slug
  const memorialBasics = siteContext.site?.id
    ? await getMemorialBasics(siteContext.site.id)
    : null
  const personName =
    (memorialBasics?.memorialName ?? siteContext.site?.name ?? null)?.trim() || null
  const knownAs = (memorialBasics?.memorialKnownAs ?? "").trim() || null

  const {
    data: { user },
  } = await supabase.auth.getUser()

  let userData: HeaderUserData | null = null

  if (user && !previewVisitor) {
    const [
      profileResult,
      pendingMediaResult,
      pendingMessagesResult,
      canManagePlatform,
      accessibleSites,
    ] = await Promise.all([
      supabase
        .from("profiles")
        .select("full_name, email_notifications")
        .eq("id", user.id)
        .single(),
      supabase
        .from("media")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("status", "pending"),
      supabase
        .from("messages")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("status", "pending"),
      hasPlatformManagementRole(supabase, user.id),
      getAccessibleSitesForUser(supabase, user.id),
    ])

    const activeMemberships = accessibleSites.memorialMemberships.filter(
      (m) => m.is_active !== false,
    )
    const canManageAnyMemorial =
      filterManageableMemorialSites(activeMemberships).length > 0

    const accessibleMemorials: AccessibleMemorialItem[] = await Promise.all(
      activeMemberships.slice(0, 15).map(async (m) => {
        const basics = m.site_id === siteContext.site?.id
          ? memorialBasics
          : await getMemorialBasics(m.site_id)
        return {
          slug: m.slug,
          name: memorialDisplayName({
            memorialName: basics?.memorialName ?? null,
            knownAs: basics?.memorialKnownAs ?? null,
            fallbackSiteName: m.name,
            slug: m.slug,
          }),
          role: m.role,
        }
      }),
    )

    userData = {
      id: user.id,
      email: user.email ?? null,
      canManagePlatform,
      canManageAnyMemorial,
      fullName: profileResult.data?.full_name ?? null,
      emailNotifications: profileResult.data?.email_notifications ?? true,
      pendingContributionsCount:
        (pendingMediaResult.count ?? 0) + (pendingMessagesResult.count ?? 0),
      accessibleMemorials,
    }
  }

  return (
    <HeaderClient
      initialUserData={userData}
      initialSiteSlug={siteContext.site?.slug ?? null}
      initialSiteName={siteContext.site?.name ?? null}
      initialPersonName={personName}
      initialKnownAs={knownAs}
    />
  )
}
