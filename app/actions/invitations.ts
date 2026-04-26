"use server"

import { createClient as createSupabaseClient } from "@supabase/supabase-js"
import { hasPlatformManagementRole } from "@/lib/authz/memberships"
import { createClient } from "@/lib/supabase/server"
import { logActivity } from "@/lib/activity-log"
import { getSiteOrigin } from "@/lib/env/site-origin"

const DEFAULT_SITE_URL = getSiteOrigin()

type InviteStatus = "invited" | "already_registered" | "invalid_email" | "error"

export type InviteResult = {
  email: string
  status: InviteStatus
  message: string
}

export type SendInvitationsResponse = {
  success: boolean
  message: string
  results: InviteResult[]
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function getInviteRedirectTo(): string {
  const base =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    DEFAULT_SITE_URL

  const withProtocol = base.startsWith("http://") || base.startsWith("https://") ? base : `https://${base}`
  const normalized = withProtocol.endsWith("/") ? withProtocol.slice(0, -1) : withProtocol
  return `${normalized}/auth/login`
}

function parseEmails(raw: string): string[] {
  return raw
    .split(/[\n,;]+/)
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean)
}

async function getAuthorizedAdmin() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { ok: false as const, message: "You must be signed in to send invitations." }
  }

  const isPlatformAdmin = await hasPlatformManagementRole(supabase, user.id)
  if (!isPlatformAdmin) {
    return { ok: false as const, message: "Admin access required." }
  }

  return { ok: true as const, userId: user.id }
}

function getServiceRoleClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    return null
  }

  return createSupabaseClient(supabaseUrl, serviceRoleKey)
}

export async function sendAdminInvitations(rawEmails: string): Promise<SendInvitationsResponse> {
  const adminAuth = await getAuthorizedAdmin()
  if (!adminAuth.ok) {
    return {
      success: false,
      message: adminAuth.message,
      results: [],
    }
  }

  const emails = Array.from(new Set(parseEmails(rawEmails)))
  if (emails.length === 0) {
    return {
      success: false,
      message: "Please enter at least one email address.",
      results: [],
    }
  }

  const supabaseAdmin = getServiceRoleClient()
  if (!supabaseAdmin) {
    return {
      success: false,
      message: "Server is missing Supabase service role credentials.",
      results: [],
    }
  }

  const redirectTo = getInviteRedirectTo()
  const results: InviteResult[] = []

  for (const email of emails) {
    if (!EMAIL_REGEX.test(email)) {
      results.push({
        email,
        status: "invalid_email",
        message: "Invalid email format.",
      })
      continue
    }

    const { error } = await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
      redirectTo,
      data: {
        invited_by: adminAuth.userId,
      },
    })

    if (!error) {
      results.push({
        email,
        status: "invited",
        message: "Invitation sent.",
      })
      continue
    }

    const errorMessage = String(error.message || "Unknown error")
    const alreadyRegistered = /already|registered|exists/i.test(errorMessage)

    results.push({
      email,
      status: alreadyRegistered ? "already_registered" : "error",
      message: alreadyRegistered ? "User already registered." : errorMessage,
    })
  }

  const invitedCount = results.filter((result) => result.status === "invited").length
  const failedCount = results.filter(
    (result) => result.status === "error" || result.status === "invalid_email"
  ).length
  const alreadyRegisteredCount = results.filter((result) => result.status === "already_registered").length

  await logActivity({
    userId: adminAuth.userId,
    action: "admin_action",
    targetType: "profile",
    details: {
      type: "admin_invitations",
      requestedCount: emails.length,
      invitedCount,
      failedCount,
      alreadyRegisteredCount,
    },
  })

  return {
    success: invitedCount > 0,
    message:
      invitedCount > 0
        ? `Sent ${invitedCount} invitation${invitedCount === 1 ? "" : "s"}.`
        : "No invitations were sent.",
    results,
  }
}

/**
 * Admin action to send a password reset email to a user.
 */
export async function sendPasswordResetEmail(
  email: string
): Promise<{ success: boolean; error?: string }> {
  const adminAuth = await getAuthorizedAdmin()
  if (!adminAuth.ok) {
    return { success: false, error: adminAuth.message }
  }

  const supabaseAdmin = getServiceRoleClient()
  if (!supabaseAdmin) {
    return { success: false, error: "Server is missing Supabase service role credentials." }
  }

  const base =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    DEFAULT_SITE_URL

  const withProtocol = base.startsWith("http://") || base.startsWith("https://") ? base : `https://${base}`
  const normalized = withProtocol.endsWith("/") ? withProtocol.slice(0, -1) : withProtocol
  const redirectTo = `${normalized}/auth/update-password`

  // Send the password reset email via Supabase's email service.
  // Note: Supabase rate-limits this to once per 60 seconds per email address.
  const { error: resetError } = await supabaseAdmin.auth.resetPasswordForEmail(
    email.trim().toLowerCase(),
    { redirectTo }
  )

  if (resetError) {
    return { success: false, error: resetError.message }
  }

  await logActivity({
    userId: adminAuth.userId,
    action: "admin_action",
    targetType: "profile",
    details: {
      type: "password_reset_sent",
      targetEmail: email.trim().toLowerCase(),
    },
  })

  return { success: true }
}
