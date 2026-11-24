"use server"

import { hasPlatformManagementRole } from "@/lib/authz/memberships"
import { createClient } from "@/lib/supabase/server"
import { sendEmail } from "@/lib/email"

export async function sendAdminTestEmail(): Promise<{
  success: boolean
  mock?: boolean
  message: string
}> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { success: false, message: "You must be signed in" }
  }

  const isPlatformAdmin = await hasPlatformManagementRole(supabase, user.id)
  if (!isPlatformAdmin) {
    return { success: false, message: "Admin access required" }
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .single()

  if (!profile) {
    return { success: false, message: "Unable to load your profile." }
  }

  const recipientEmail = user.email?.trim() || null
  if (!recipientEmail) {
    return { success: false, message: "Your profile has no email set" }
  }

  const now = new Date().toISOString()
  const result = await sendEmail({
    to: recipientEmail,
    subject: "Test Email from Admin Panel",
    html: `
      <div style="font-family: Georgia, serif; line-height: 1.6; color: #5D4E37;">
        <h2>Email notifications are working</h2>
        <p>Hello ${profile.full_name || "there"},</p>
        <p>This is a test email from the admin logs panel.</p>
        <p><strong>Sent at:</strong> ${now}</p>
      </div>
    `,
    emailType: "admin_test",
    recipientUserId: user.id,
    metadata: {
      trigger: "admin_logs_test_button",
    },
  })

  if (!result.success) {
    return { success: false, message: "Send failed. Check email logs for details." }
  }

  if (result.mock) {
    return { success: true, mock: true, message: "Mock send succeeded (RESEND_API_KEY missing)." }
  }

  return { success: true, message: `Test email sent to ${recipientEmail}.` }
}
