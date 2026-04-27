import { redirect } from "next/navigation"
import { OriginStoryEditor } from "@/components/admin/origin-story-editor"
import { hasPlatformManagementRole } from "@/lib/authz/memberships"
import { getOriginStorySettings } from "@/lib/platform-settings/origin-story"
import { createClient } from "@/lib/supabase/server"

export const dynamic = "force-dynamic"

export default async function PlatformOriginStoryPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect("/auth/login?redirect=/platform-admin/origin-story")
  }
  const isPlatformManager = await hasPlatformManagementRole(supabase, user.id)
  if (!isPlatformManager) {
    redirect("/platform-admin")
  }

  const originStory = await getOriginStorySettings()

  return (
    <div className="space-y-6">
      <div className="pl-12 md:pl-0">
        <h1 className="text-2xl md:text-3xl font-semibold text-primary">Origin Story Governance</h1>
        <p className="text-muted-foreground">
          Platform-managed mission copy and per-surface visibility controls (off / light / full)
          for the canonical OurEchoes.org homepage. This is a single global record, not per-memorial.
        </p>
      </div>

      <OriginStoryEditor initialContent={originStory} />
    </div>
  )
}
