"use server"

import { createHash } from "node:crypto"
import { revalidatePath } from "next/cache"
import { headers } from "next/headers"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { logActivity } from "@/lib/activity-log"
import { checkRateLimit } from "@/lib/security/rate-limit.mjs"
import {
  buildPublicReportSubmissionInput,
  submitPlatformReportWithDeps,
} from "@/lib/moderation/report-intake-core.mjs"
import { screenAndQuarantineSubmissionWithDeps } from "@/lib/moderation/content-shield.mjs"

export type SubmitReportActionResult =
  | {
      ok: true
      reportId: string | null
      isUrgent: boolean
      autoHoldApplied: boolean
    }
  | { ok: false; error: string }

async function buildAnonymousReporterFingerprint(): Promise<string | null> {
  try {
    const h = await headers()
    const rawIp =
      h.get("x-forwarded-for")?.split(",")[0]?.trim()
      || h.get("x-real-ip")?.trim()
      || ""
    const ua = h.get("user-agent")?.trim() || ""
    if (!rawIp && !ua) return "unknown"
    const salt = process.env.SUPABASE_SERVICE_ROLE_KEY || "oe-report-salt"
    return createHash("sha256")
      .update(`${salt}|${rawIp}|${ua}`)
      .digest("hex")
      .slice(0, 32)
  } catch {
    return null
  }
}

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
  const reporterFingerprint = await buildAnonymousReporterFingerprint()
  const rateLimitResult = checkRateLimit(
    `report:${reporterFingerprint ?? "unknown"}`,
    { limit: 10, windowMs: 15 * 60 * 1000 },
  )
  if (!rateLimitResult.ok) {
    return {
      ok: false,
      error: `Too many submissions. Please wait ${rateLimitResult.retryAfterSeconds}s and try again.`,
    }
  }

  const result = (await submitPlatformReportWithDeps(
    {
      authClient: supabase,
      adminClientFactory: () => createAdminClient(),
      logActivity: (params: Parameters<typeof logActivity>[0]) => logActivity(params),
    },
    buildPublicReportSubmissionInput(input, { reporterFingerprint }),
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

  if (!user?.id) {
    return {
      ok: true,
      quarantined: false,
      reasons: [],
      rejectionReason: null,
    }
  }

  const result = (await screenAndQuarantineSubmissionWithDeps(
    {
      adminClientFactory: () => createAdminClient(),
      logActivity: (params: Parameters<typeof logActivity>[0]) => logActivity(params),
    },
    {
      ...input,
      authorUserId: user.id,
    },
  )) as ScreenSubmissionActionResult

  if (result.quarantined) {
    revalidatePath("/platform-admin/reports")
  }

  return result
}
