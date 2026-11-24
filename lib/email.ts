import { Resend } from "resend"
import { createClient } from "@supabase/supabase-js"
import type { SupabaseClient } from "@supabase/supabase-js"
import { buildEmailLogRow, truncateString as truncateForLog } from "./email-log.mjs"
import {
  escapeHtml as escapeHtmlRaw,
  contentApprovedEmail as contentApprovedEmailRaw,
  contentRejectedEmail as contentRejectedEmailRaw,
  newCommentEmail as newCommentEmailRaw,
  newHeartEmail as newHeartEmailRaw,
  contentStatusChangedEmail as contentStatusChangedEmailRaw,
} from "./email-templates.mjs"

const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || "OurEchoes <admin@ourechoes.org>"
const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME || "OurEchoes"
const EMAIL_LOG_TIMEOUT_MS = 1500

let cachedResendClient: Resend | null | undefined
let cachedServiceClient: SupabaseClient | null | undefined

export function escapeHtml(value: unknown): string {
  return escapeHtmlRaw(value)
}

const getResendClient = () => {
  if (cachedResendClient !== undefined) return cachedResendClient
  cachedResendClient = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null
  return cachedResendClient
}

// Use service role for logging (bypasses RLS).
const getServiceClient = () => {
  if (cachedServiceClient !== undefined) return cachedServiceClient

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceRoleKey) {
    cachedServiceClient = null
    return cachedServiceClient
  }

  cachedServiceClient = createClient(supabaseUrl, serviceRoleKey)
  return cachedServiceClient
}

const withTimeout = async <T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> => {
  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs)
  })
  return Promise.race([promise, timeoutPromise])
}

const truncateString = (value: string, max = 400) =>
  truncateForLog(value, max) as string

const logToConsole = (
  level: "log" | "warn" | "error",
  event: string,
  metadata: Record<string, unknown>
) => {
  console[level](`[Email:${event}]`, metadata)
}

interface EmailParams {
  to: string
  subject: string
  html: string
  emailType?: string
  relatedContentType?: string
  relatedContentId?: string
  recipientUserId?: string
  siteId?: string | null
  metadata?: Record<string, unknown>
}

async function logEmail(params: {
  to: string
  subject: string
  emailType: string
  status: "sent" | "failed" | "mock"
  errorMessage?: string
  relatedContentType?: string
  relatedContentId?: string
  recipientUserId?: string
  siteId?: string | null
  metadata?: Record<string, unknown>
}) {
  const supabase = getServiceClient()
  if (!supabase) {
    logToConsole("warn", "log_skipped_no_service_client", {
      emailType: params.emailType,
      status: params.status,
    })
    return
  }

  const row = buildEmailLogRow(params)

  try {
    const { error } = await withTimeout(
      Promise.resolve(supabase.from("email_logs").insert(row)),
      EMAIL_LOG_TIMEOUT_MS,
      "email log insert"
    )
    if (error) {
      logToConsole("error", "log_insert_failed", {
        emailType: params.emailType,
        status: params.status,
        recipientUserId: params.recipientUserId ?? null,
        siteId: params.siteId ?? null,
        error: error.message || String(error),
      })
    }
  } catch (err) {
    logToConsole("error", "log_insert_failed", {
      emailType: params.emailType,
      status: params.status,
      recipientUserId: params.recipientUserId ?? null,
      siteId: params.siteId ?? null,
      error: err instanceof Error ? err.message : String(err),
    })
  }
}

export async function sendEmail({
  to,
  subject,
  html,
  emailType = "general",
  relatedContentType,
  relatedContentId,
  recipientUserId,
  siteId,
  metadata,
}: EmailParams) {
  const resend = getResendClient()
  const sendStart = Date.now()

  if (!resend) {
    logToConsole("warn", "mock_send_no_resend_key", {
      to,
      emailType,
      subject: truncateString(subject, 120),
    })

    await logEmail({
      to,
      subject,
      emailType,
      status: "mock",
      relatedContentType,
      relatedContentId,
      recipientUserId,
      siteId,
      metadata: {
        provider: "resend",
        mode: "mock",
        ...metadata,
      },
    })

    return { success: true, mock: true }
  }

  try {
    const { data, error } = await resend.emails.send({
      from: FROM_EMAIL,
      to,
      subject,
      html,
    })
    const durationMs = Date.now() - sendStart

    if (error) {
      logToConsole("error", "provider_send_failed", {
        to,
        emailType,
        durationMs,
        providerError: error,
      })

      await logEmail({
        to,
        subject,
        emailType,
        status: "failed",
        errorMessage: JSON.stringify(error),
        relatedContentType,
        relatedContentId,
        recipientUserId,
        siteId,
        metadata: {
          provider: "resend",
          durationMs,
          ...metadata,
        },
      })

      return { success: false, error }
    }

    await logEmail({
      to,
      subject,
      emailType,
      status: "sent",
      relatedContentType,
      relatedContentId,
      recipientUserId,
      siteId,
      metadata: {
        provider: "resend",
        durationMs,
        providerMessageId: data?.id ?? null,
        ...metadata,
      },
    })

    return { success: true }
  } catch (err) {
    const durationMs = Date.now() - sendStart
    logToConsole("error", "unexpected_send_error", {
      to,
      emailType,
      durationMs,
      error: err instanceof Error ? err.message : String(err),
    })

    await logEmail({
      to,
      subject,
      emailType,
      status: "failed",
      errorMessage: err instanceof Error ? err.message : String(err),
      relatedContentType,
      relatedContentId,
      recipientUserId,
      siteId,
      metadata: {
        provider: "resend",
        durationMs,
        ...metadata,
      },
    })

    return { success: false, error: err }
  }
}

export function contentApprovedEmail(params: {
  userName: string
  contentType: "photo" | "video" | "message"
  contentTitle: string
  viewUrl: string
}) {
  return contentApprovedEmailRaw(params, SITE_NAME)
}

export function contentRejectedEmail(params: {
  userName: string
  contentType: "photo" | "video" | "message"
  contentTitle: string
  reason?: string | null
}) {
  return contentRejectedEmailRaw(params, SITE_NAME)
}

export function newCommentEmail(params: {
  userName: string
  contentType: "photo" | "video" | "message"
  contentTitle: string
  commenterName: string
  commentText: string
  viewUrl: string
}) {
  return newCommentEmailRaw(params, SITE_NAME)
}

export function newHeartEmail(params: {
  userName: string
  contentType: "photo" | "video" | "message" | "comment"
  contentTitle: string
  hearterName: string
  viewUrl: string
}) {
  return newHeartEmailRaw(params, SITE_NAME)
}

export function contentStatusChangedEmail(params: {
  userName: string
  contentType: "photo" | "video" | "message" | "comment"
  contentTitle: string
  newStatus: "approved" | "rejected" | "pending"
  reason?: string | null
  viewUrl?: string
}) {
  return contentStatusChangedEmailRaw(params, SITE_NAME)
}
