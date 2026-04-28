"use server"

import { revalidatePath } from "next/cache"
import { Resend } from "resend"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { logActivity } from "@/lib/activity-log"
import { hasPlatformManagementRole } from "@/lib/authz/memberships"
import {
  cancelSoftDeleteSiteWithDeps,
  hardPurgeSiteWithDeps,
  reinstateSiteWithDeps,
  softDeleteSiteWithDeps,
  suspendSiteWithDeps,
} from "./site-lifecycle.mjs"

export type SiteLifecycleResult =
  | {
      ok: true
      siteId?: string
      slug?: string
      scheduledPurgeAt?: string | null
      alreadySuspended?: boolean
      alreadyActive?: boolean
      alreadyDeleted?: boolean
      storageObjectsRemoved?: number
    }
  | { ok: false; error: string }

function buildDeps() {
  return {
    adminClientFactory: () => createAdminClient(),
    logActivity: (params: Parameters<typeof logActivity>[0]) => logActivity(params),
  }
}

export async function suspendSite(input: {
  siteId: string
  reason?: string | null
}): Promise<SiteLifecycleResult> {
  const supabase = await createClient()
  const result = (await suspendSiteWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as SiteLifecycleResult
  if (result.ok) {
    revalidatePath("/platform-admin/sites")
    if (result.siteId) revalidatePath(`/platform-admin/sites/${result.siteId}`)
  }
  return result
}

export async function reinstateSite(input: { siteId: string }): Promise<SiteLifecycleResult> {
  const supabase = await createClient()
  const result = (await reinstateSiteWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as SiteLifecycleResult
  if (result.ok) {
    revalidatePath("/platform-admin/sites")
    if (result.siteId) revalidatePath(`/platform-admin/sites/${result.siteId}`)
  }
  return result
}

export async function softDeleteSite(input: {
  siteId: string
  slugConfirmation: string
  gracePeriodMs?: number
}): Promise<SiteLifecycleResult> {
  const supabase = await createClient()
  const result = (await softDeleteSiteWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as SiteLifecycleResult
  if (result.ok) {
    revalidatePath("/platform-admin/sites")
    if (result.siteId) revalidatePath(`/platform-admin/sites/${result.siteId}`)
  }
  return result
}

export async function cancelSiteSoftDelete(input: { siteId: string }): Promise<SiteLifecycleResult> {
  const supabase = await createClient()
  const result = (await cancelSoftDeleteSiteWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as SiteLifecycleResult
  if (result.ok) {
    revalidatePath("/platform-admin/sites")
    if (result.siteId) revalidatePath(`/platform-admin/sites/${result.siteId}`)
  }
  return result
}

export async function hardPurgeSite(input: {
  siteId: string
  slugConfirmation: string
}): Promise<SiteLifecycleResult> {
  const supabase = await createClient()
  const result = (await hardPurgeSiteWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as SiteLifecycleResult
  if (result.ok) {
    revalidatePath("/platform-admin/sites")
  }
  return result
}

// ---------------------------------------------------------------------------
// Setup-reminder email
// ---------------------------------------------------------------------------

function buildSetupReminderHtml(personName: string, adminUrl: string): string {
  return `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:0;background:#f9fafb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;padding:40px 0">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;padding:40px;border:1px solid #e5e7eb">
        <tr><td style="text-align:center;padding-bottom:24px">
          <h1 style="margin:0;font-size:22px;color:#111827">OurEchoes</h1>
        </td></tr>
        <tr><td style="font-size:16px;line-height:1.6;color:#374151">
          <p>Hello,</p>
          <p>
            We noticed you started a memorial for <strong>${personName}</strong> but
            haven't had a chance to finish setting it up yet. We completely understand
            — there's no rush, and we know this can be an emotional process.
          </p>
          <p>
            Whenever you're ready, you can pick up right where you left off:
          </p>
          <p style="text-align:center;padding:16px 0">
            <a href="${adminUrl}"
               style="display:inline-block;padding:12px 28px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600">
              Continue setting up the memorial
            </a>
          </p>
          <p>
            As a gentle heads-up, incomplete memorial sites that remain inactive may
            be archived after 7 days to keep the platform tidy. You can always reach
            out to us if you need more time — we're here to help.
          </p>
          <p>
            Take care of yourself.<br />
            — The OurEchoes Team
          </p>
        </td></tr>
        <tr><td style="padding-top:24px;border-top:1px solid #e5e7eb;font-size:13px;color:#9ca3af;text-align:center">
          <p style="margin:0">OurEchoes.org — Preserving the memories that matter</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`.trim()
}

export type SendSetupReminderResult = { ok: true } | { ok: false; error: string }

export async function sendSetupReminderAction(input: {
  siteId: string
}): Promise<SendSetupReminderResult> {
  // 1. Verify caller is Platform Admin
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: "Not authenticated" }

  const authorized = await hasPlatformManagementRole(supabase, user.id)
  if (!authorized) return { ok: false, error: "Not authorized" }

  const admin = createAdminClient()

  // 2. Fetch site details
  const { data: site, error: siteErr } = await admin
    .from("sites")
    .select("id, slug")
    .eq("id", input.siteId)
    .single()

  if (siteErr || !site) {
    return { ok: false, error: siteErr?.message ?? "Site not found" }
  }

  // Fetch the person name from site_settings
  const { data: nameRow } = await admin
    .from("site_settings")
    .select("value")
    .eq("site_id", input.siteId)
    .eq("key", "memorial_name")
    .maybeSingle()
  const personName = (nameRow?.value as string) || "your loved one"

  // 3. Find memorial admin's email
  const { data: membership, error: memErr } = await admin
    .from("site_memberships")
    .select("user_id")
    .eq("site_id", input.siteId)
    .eq("role", "memorial_admin")
    .limit(1)
    .single()

  if (memErr || !membership) {
    return { ok: false, error: "No memorial admin found for this site" }
  }

  const { data: adminUser, error: userErr } = await admin.auth.admin.getUserById(
    membership.user_id,
  )

  if (userErr || !adminUser?.user?.email) {
    return { ok: false, error: "Could not retrieve memorial admin email" }
  }

  const recipientEmail = adminUser.user.email
  const adminUrl = `https://${site.slug}.ourechoes.org/admin/site-setup`

  // 4. Send email via Resend
  const resend = new Resend(process.env.RESEND_API_KEY)
  const { error: sendErr } = await resend.emails.send({
    from: "OurEchoes.org <noreply@ourechoes.org>",
    to: recipientEmail,
    subject: `Your memorial for ${personName} needs your attention`,
    html: buildSetupReminderHtml(personName, adminUrl),
  })

  if (sendErr) {
    return { ok: false, error: `Failed to send email: ${sendErr.message}` }
  }

  // 5. Update reminder_sent_at
  await admin
    .from("sites")
    .update({ reminder_sent_at: new Date().toISOString() })
    .eq("id", input.siteId)

  // 6. Log to site_activity_log (new table)
  await admin.from("site_activity_log").insert({
    site_id: input.siteId,
    actor_id: user.id,
    action_type: "reminder_sent",
    metadata: { recipient_email: recipientEmail },
  })

  // 7. Log to activity_logs for platform audit trail
  await logActivity({
    userId: user.id,
    action: "admin_action",
    targetType: "site",
    targetId: input.siteId,
    siteId: input.siteId,
    details: { action: "setup_reminder_sent", recipient_email: recipientEmail, person_name: personName },
  })

  revalidatePath("/platform-admin/sites")
  revalidatePath(`/platform-admin/sites/${input.siteId}`)

  return { ok: true }
}
