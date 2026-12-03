import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { hasPlatformManagementRole } from "@/lib/authz/memberships"
import { listAllSiteDomains } from "@/lib/domains/resolve-custom-domain"
import { PlatformDomainsClient } from "./domains-client"

export const dynamic = "force-dynamic"

export default async function PlatformDomainsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/auth/login?redirect=/platform-admin/domains")
  }

  const isPlatformManager = await hasPlatformManagementRole(supabase, user.id)
  if (!isPlatformManager) {
    redirect("/admin")
  }

  const domains = await listAllSiteDomains()

  return (
    <div className="space-y-6">
      <div className="pl-12 md:pl-0">
        <h1 className="font-serif text-3xl text-foreground">Custom Domains</h1>
        <p className="mt-1 text-muted-foreground">
          Inspect, re-verify, or remove custom hostnames connected across all memorial sites.
        </p>
      </div>

      <PlatformDomainsClient initialDomains={domains} />
    </div>
  )
}
