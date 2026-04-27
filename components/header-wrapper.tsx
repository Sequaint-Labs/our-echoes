import { hasPlatformManagementRole } from "@/lib/authz/memberships"
import { hasSupabasePublicEnv } from "@/lib/supabase/config"
import { filterManageableMemorialSites, getAccessibleSitesForUser } from "@/lib/authz/user-sites"
import { createClient } from "@/lib/supabase/server"
import { HeaderClient, type HeaderUserData } from "@/components/header-client"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"

export async function HeaderWrapper() {
  const siteContext = await resolveCurrentSite()
  const memorialBasics = siteContext.site?.id
    ? await getMemorialBasics(siteContext.site.id)
    : null
  const personName =
    (memorialBasics?.memorialName ?? siteContext.site?.name ?? null)?.trim() || null
  const knownAs = (memorialBasics?.memorialKnownAs ?? "").trim() || null

  if (!hasSupabasePublicEnv()) {
    return (
      <HeaderClient
        initialUserData={null}
        initialSiteSlug={siteContext.site?.slug ?? null}
        initialSiteName={siteContext.site?.name ?? null}
        initialPersonName={personName}
        initialKnownAs={knownAs}
        initialSupabaseAvailable={false}
      />
    )
  }

  const supabase = await createClient()
  
  const { data: { user } } = await supabase.auth.getUser()
  
  let userData: HeaderUserData | null = null
  
  if (user) {
    const [profileResult, pendingMediaResult, pendingMessagesResult, canManagePlatform, accessibleSites] = await Promise.all([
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

    const canManageAnyMemorial =
      filterManageableMemorialSites(accessibleSites.memorialMemberships).length > 0

    userData = {
      id: user.id,
      email: user.email ?? null,
      canManagePlatform,
      canManageAnyMemorial,
      fullName: profileResult.data?.full_name ?? null,
      emailNotifications: profileResult.data?.email_notifications ?? true,
      pendingContributionsCount: (pendingMediaResult.count ?? 0) + (pendingMessagesResult.count ?? 0),
    }
  }
  
  return (
    <HeaderClient
      initialUserData={userData}
      initialSiteSlug={siteContext.site?.slug ?? null}
      initialSiteName={siteContext.site?.name ?? null}
      initialPersonName={personName}
      initialKnownAs={knownAs}
      initialSupabaseAvailable={true}
    />
  )
}
