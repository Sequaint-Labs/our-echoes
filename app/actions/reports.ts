"use server"

import { revalidatePath } from "next/cache"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { logActivity } from "@/lib/activity-log"
import { submitPlatformReportWithDeps } from "@/lib/moderation/report-intake-core.mjs"
import { screenAndQuarantineSubmissionWithDeps } from "@/lib/moderation/content-shield.mjs"

export type SubmitReportActionResult =
  | {
      ok: true
      reportId: string | null
      isUrgent: boolean
      autoHoldApplied: boolean
    }
  | { ok: false; error: string }

export async function submitFeedbackOrReportAction(input: {
  kind: "abuse_report" | "feedback"
  category: string
  message: string
  reporterEmail?: string | null
  siteId?: string | null
  siteSlug?: string | null
  contentType?: string | null
  contentId?: string | null
  pageUrl?: string | null
}): Promise<SubmitReportActionResult> {
  const supabase = await createClient()
  const result = (await submitPlatformReportWithDeps(
    {
      authClient: supabase,
      adminClientFactory: () => createAdminClient(),
      logActivity: (params: Parameters<typeof logActivity>[0]) => logActivity(params),
    },
    input,
  )) as SubmitReportActionResult

  if (result.ok) {
    revalidatePath("/platform-admin/reports")
  }
  return result
}

export type ScreenSubmissionActionResult = {
  ok: true
  quarantined: boolean
  reasons: string[]
  rejectionReason: string | null
}

export async function screenSubmittedContributionAction(input: {
  siteId?: string | null
  contentType?: "media" | "message" | "comment" | null
  contentId?: string | null
  title?: string | null
  text?: string | null
  captions?: string[]
  pageUrl?: string | null
}): Promise<ScreenSubmissionActionResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const result = (await screenAndQuarantineSubmissionWithDeps(
    {
      adminClientFactory: () => createAdminClient(),
      logActivity: (params: Parameters<typeof logActivity>[0]) => logActivity(params),
    },
    {
      ...input,
      authorUserId: user?.id ?? null,
    },
  )) as ScreenSubmissionActionResult

  if (result.quarantined) {
    revalidatePath("/platform-admin/reports")
  }

  return result
}
