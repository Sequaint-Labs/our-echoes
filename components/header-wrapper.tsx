import { hasPlatformManagementRole } from "@/lib/authz/memberships"
import { hasSupabasePublicEnv } from "@/lib/supabase/config"
import { createClient } from "@/lib/supabase/server"
import { HeaderClient, type HeaderUserData } from "@/components/header-client"
import { resolveCurrentSite } from "@/lib/tenancy/site-resolver"

export async function HeaderWrapper() {
  const siteContext = await resolveCurrentSite()
  if (!hasSupabasePublicEnv()) {
    return (
      <HeaderClient
        initialUserData={null}
        initialSiteSlug={siteContext.site?.slug ?? null}
        initialSiteName={siteContext.site?.name ?? null}
        initialSupabaseAvailable={false}
      />
    )
  }

  const supabase = await createClient()
  
  const { data: { user } } = await supabase.auth.getUser()
  
  let userData: HeaderUserData | null = null
  
  if (user) {
    const [profileResult, pendingMediaResult, pendingMessagesResult, canManagePlatform] = await Promise.all([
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
    ])
    
    userData = {
      id: user.id,
      email: user.email ?? null,
      isAdmin: canManagePlatform,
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
      initialSupabaseAvailable={true}
    />
  )
}
