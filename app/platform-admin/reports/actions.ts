"use server"

import { revalidatePath } from "next/cache"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { logActivity } from "@/lib/activity-log"
import { updatePlatformReportStatusWithDeps } from "@/lib/moderation/report-intake-core.mjs"

export type UpdateReportStatusResult =
  | { ok: true; reportId: string; status: string }
  | { ok: false; error: string }

export async function updatePlatformReportStatusAction(input: {
  reportId: string
  status: "open" | "investigating" | "resolved" | "dismissed"
  resolutionNote?: string | null
}): Promise<UpdateReportStatusResult> {
  const supabase = await createClient()
  const result = (await updatePlatformReportStatusWithDeps(
    {
      authClient: supabase,
      adminClientFactory: () => createAdminClient(),
      logActivity: (params: Parameters<typeof logActivity>[0]) => logActivity(params),
    },
    input,
  )) as UpdateReportStatusResult

  if (result.ok) {
    revalidatePath("/platform-admin/reports")
  }

  return result
}
