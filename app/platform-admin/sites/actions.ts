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
  placeSiteDisputeHoldWithDeps,
  reinstateSiteWithDeps,
  releaseSiteDisputeHoldWithDeps,
  softDeleteSiteWithDeps,
  suspendSiteWithDeps,
} from "./site-lifecycle.mjs"

export type SiteLifecycleResult =
  | {
      ok: true
      siteId?: string
      slug?: string
      scheduledPurgeAt?: string | null
      disputeHoldAt?: string | null
      reason?: string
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

export async function placeSiteDisputeHold(input: {
  siteId: string
  reason: string
}): Promise<SiteLifecycleResult> {
  const supabase = await createClient()
  const result = (await placeSiteDisputeHoldWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as SiteLifecycleResult
  if (result.ok) {
    revalidatePath("/platform-admin/sites")
    if (result.siteId) revalidatePath(`/platform-admin/sites/${result.siteId}`)
    revalidatePath("/platform-admin/reports")
  }
  return result
}

export async function releaseSiteDisputeHold(input: {
  siteId: string
  note?: string | null
}): Promise<SiteLifecycleResult> {
  const supabase = await createClient()
  const result = (await releaseSiteDisputeHoldWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as SiteLifecycleResult
  if (result.ok) {
    revalidatePath("/platform-admin/sites")
    if (result.siteId) revalidatePath(`/platform-admin/sites/${result.siteId}`)
    revalidatePath("/platform-admin/reports")
  }
  return result
}

// ---------------------------------------------------------------------------
// Setup-reminder email
// ---------------------------------------------------------------------------

function buildSetupReminderHtml(personName: string, adminUrl: string, recipientName?: string | null, customBody?: string): string {
  const greeting = recipientName ? `Hello ${recipientName},` : "Hello,"
  const bodyContent = customBody
    ? customBody.split("\n").map((line) => `<p>${line || "&nbsp;"}</p>`).join("\n          ")
    : `<p>${greeting}</p>
          <p>
            We noticed you started a memorial for <strong>${personName}</strong> but haven't had a chance to finish setting it up yet. We completely understand - there's no rush, and we know this can be an emotional process.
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
            As a gentle heads-up, incomplete memorial sites that remain inactive may be archived after 7 days. You can always reach out to us if you need more time - we're here to help.
          </p>
          <p>
            Take care of yourself.<br />
            - The OurEchoes Team
          </p>`
  return `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:0;background:#f9fafb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;padding:40px 0">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;padding:40px;border:1px solid #e5e7eb">
        <tr><td style="text-align:center;padding-bottom:24px">
          <img src="https://www.ourechoes.org/brand/ads/png/echoes-landscape-600x150.png" alt="OurEchoes.org" width="200" style="display:inline-block;max-width:200px;height:auto" />
        </td></tr>
        <tr><td style="font-size:16px;line-height:1.6;color:#374151">
          ${bodyContent}
        </td></tr>
        <tr><td style="padding-top:24px;border-top:1px solid #e5e7eb;font-size:13px;color:#9ca3af;text-align:center">
          <p style="margin:0">OurEchoes.org - Preserving the memories that matter</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`.trim()
}

export type SetupReminderPreview = {
  ok: true
  recipientEmail: string
  subject: string
  htmlBody: string
  textBody: string
}

export type SetupReminderPreviewResult = SetupReminderPreview | { ok: false; error: string }

export type SendSetupReminderResult = { ok: true } | { ok: false; error: string }

type ReminderContext =
  | { error: string }
  | {
      user: { id: string }
      admin: ReturnType<typeof createAdminClient>
      site: { id: string; slug: string }
      personName: string
      recipientEmail: string
      recipientName: string | null
      adminUrl: string
    }

async function resolveReminderContext(siteId: string): Promise<ReminderContext> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: "Not authenticated" }

  const authorized = await hasPlatformManagementRole(supabase, user.id)
  if (!authorized) return { error: "Not authorized" }

  const admin = createAdminClient()

  const { data: site, error: siteErr } = await admin
    .from("sites")
    .select("id, slug")
    .eq("id", siteId)
    .single()

  if (siteErr || !site) {
    return { error: siteErr?.message ?? "Site not found" }
  }

  const { data: nameRow } = await admin
    .from("site_settings")
    .select("value")
    .eq("site_id", siteId)
    .eq("key", "memorial_name")
    .maybeSingle()
  const personName = (nameRow?.value as string) || "your loved one"

  const { data: membership, error: memErr } = await admin
    .from("site_memberships")
    .select("user_id")
    .eq("site_id", siteId)
    .eq("role", "memorial_admin")
    .limit(1)
    .single()

  if (memErr || !membership) {
    return { error: "No memorial admin found for this site" }
  }

  const { data: adminUser, error: userErr } = await admin.auth.admin.getUserById(
    membership.user_id,
  )

  if (userErr || !adminUser?.user?.email) {
    return { error: "Could not retrieve memorial admin email" }
  }

  const recipientEmail = adminUser.user.email
  const { data: profile } = await admin
    .from("profiles")
    .select("full_name, first_name")
    .eq("id", membership.user_id)
    .maybeSingle()
  const recipientName = profile?.first_name || profile?.full_name || null
  const adminUrl = `https://${site.slug}.ourechoes.org/admin/site-setup`

  return { user, admin, site, personName, recipientEmail, recipientName, adminUrl }
}

function htmlToPlainText(html: string): string {
  return html
    .replace(/<a[^>]+href="([^"]*)"[^>]*>[^<]*<\/a>/gi, "$1")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<\/tr>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/^[ \t]+/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

export async function previewSetupReminderAction(input: {
  siteId: string
}): Promise<SetupReminderPreviewResult> {
  const ctx = await resolveReminderContext(input.siteId)
  if ("error" in ctx) return { ok: false, error: ctx.error }

  const subject = `Your memorial for ${ctx.personName} needs your attention`
  const htmlBody = buildSetupReminderHtml(ctx.personName, ctx.adminUrl, ctx.recipientName)
  const textBody = htmlToPlainText(htmlBody)

  return { ok: true, recipientEmail: ctx.recipientEmail, subject, htmlBody, textBody }
}

export async function sendSetupReminderAction(input: {
  siteId: string
  customTextBody?: string
}): Promise<SendSetupReminderResult> {
  const ctx = await resolveReminderContext(input.siteId)
  if ("error" in ctx) return { ok: false, error: ctx.error }

  if (!process.env.RESEND_API_KEY) {
    return { ok: false, error: "Resend API key is not configured. Please set RESEND_API_KEY." }
  }

  const subject = `Your memorial for ${ctx.personName} needs your attention`
  const html = input.customTextBody
    ? buildSetupReminderHtml(ctx.personName, ctx.adminUrl, ctx.recipientName, input.customTextBody)
    : buildSetupReminderHtml(ctx.personName, ctx.adminUrl, ctx.recipientName)

  const resend = new Resend(process.env.RESEND_API_KEY)
  const { error: sendErr } = await resend.emails.send({
    from: "OurEchoes.org <ourechoes@sequaint.com>",
    to: ctx.recipientEmail,
    subject,
    html,
  })

  if (sendErr) {
    return { ok: false, error: `Failed to send email: ${sendErr.message}` }
  }

  await ctx.admin
    .from("sites")
    .update({ reminder_sent_at: new Date().toISOString() })
    .eq("id", input.siteId)

  await ctx.admin.from("site_activity_log").insert({
    site_id: input.siteId,
    actor_id: ctx.user.id,
    action_type: "reminder_sent",
    metadata: { recipient_email: ctx.recipientEmail },
  })

  await logActivity({
    userId: ctx.user.id,
    action: "admin_action",
    targetType: "site",
    targetId: input.siteId,
    siteId: input.siteId,
    details: { action: "setup_reminder_sent", recipient_email: ctx.recipientEmail, person_name: ctx.personName },
  })

  revalidatePath("/platform-admin/sites")
  revalidatePath(`/platform-admin/sites/${input.siteId}`)

  return { ok: true }
}
