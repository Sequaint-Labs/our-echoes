import { Resend } from "resend"
import { createClient } from "@supabase/supabase-js"
import type { SupabaseClient } from "@supabase/supabase-js"

const FROM_EMAIL = "Peter Nelson Memorial <admin@tudhopenelson.com>"
const SITE_NAME = "Peter Nelson Memorial"
const EMAIL_LOG_TIMEOUT_MS = 1500

let cachedResendClient: Resend | null | undefined
let cachedServiceClient: SupabaseClient | null | undefined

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
  value.length > max ? `${value.slice(0, max)}...` : value

const sanitizeMetadata = (
  metadata: Record<string, unknown> | undefined
): Record<string, unknown> | null => {
  if (!metadata) return null
  const entries = Object.entries(metadata)
  if (entries.length === 0) return null

  const sanitized = entries.slice(0, 40).reduce<Record<string, unknown>>((acc, [key, value]) => {
    if (typeof value === "string") {
      acc[key] = truncateString(value)
      return acc
    }
    if (value instanceof Error) {
      acc[key] = {
        name: value.name,
        message: truncateString(value.message),
      }
      return acc
    }
    acc[key] = value
    return acc
  }, {})

  return sanitized
}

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

  try {
    await withTimeout(
      Promise.resolve(
        supabase.from("email_logs").insert({
          recipient_email: params.to,
          recipient_user_id: params.recipientUserId || null,
          email_type: params.emailType,
          subject: params.subject,
          status: params.status,
          error_message: params.errorMessage || null,
          metadata: sanitizeMetadata({
            relatedContentType: params.relatedContentType ?? null,
            relatedContentId: params.relatedContentId ?? null,
            ...params.metadata,
          }),
        }),
      ),
      EMAIL_LOG_TIMEOUT_MS,
      "email log insert"
    )
  } catch (err) {
    logToConsole("error", "log_insert_failed", {
      emailType: params.emailType,
      status: params.status,
      recipientUserId: params.recipientUserId ?? null,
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
      metadata: {
        provider: "resend",
        durationMs,
        ...metadata,
      },
    })
    
    return { success: false, error: err }
  }
}

// Email templates

export function contentApprovedEmail(params: {
  userName: string
  contentType: "photo" | "video" | "message"
  contentTitle: string
  viewUrl: string
}) {
  const { userName, contentType, contentTitle, viewUrl } = params
  
  return {
    subject: `Your ${contentType} has been approved - ${SITE_NAME}`,
    html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: Georgia, serif; line-height: 1.6; color: #5D4E37; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #FAF6F1;">
  <div style="background-color: #FFFFFF; border-radius: 8px; padding: 32px; border: 1px solid #E8E0D5;">
    <h1 style="color: #5D4E37; font-size: 24px; margin-bottom: 24px; font-weight: normal;">
      Good news, ${userName}!
    </h1>
    
    <p style="margin-bottom: 16px;">
      Your ${contentType} <strong>"${contentTitle}"</strong> has been approved and is now live on the ${SITE_NAME} website.
    </p>
    
    <p style="margin-bottom: 24px;">
      Thank you for sharing this memory of Peter. Your contribution helps keep his legacy alive.
    </p>
    
    <div style="text-align: center; margin: 32px 0;">
      <a href="${viewUrl}" style="display: inline-block; background-color: #8B7355; color: #FFFFFF; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-size: 16px;">
        View Your ${contentType.charAt(0).toUpperCase() + contentType.slice(1)}
      </a>
    </div>
    
    <hr style="border: none; border-top: 1px solid #E8E0D5; margin: 32px 0;">
    
    <p style="font-size: 14px; color: #8B7355; text-align: center;">
      ${SITE_NAME}
    </p>
  </div>
</body>
</html>
    `,
  }
}

export function contentRejectedEmail(params: {
  userName: string
  contentType: "photo" | "video" | "message"
  contentTitle: string
  reason?: string | null
}) {
  const { userName, contentType, contentTitle, reason } = params
  
  return {
    subject: `Update on your ${contentType} submission - ${SITE_NAME}`,
    html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: Georgia, serif; line-height: 1.6; color: #5D4E37; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #FAF6F1;">
  <div style="background-color: #FFFFFF; border-radius: 8px; padding: 32px; border: 1px solid #E8E0D5;">
    <h1 style="color: #5D4E37; font-size: 24px; margin-bottom: 24px; font-weight: normal;">
      Hello ${userName},
    </h1>
    
    <p style="margin-bottom: 16px;">
      We wanted to let you know that your ${contentType} <strong>"${contentTitle}"</strong> could not be published at this time.
    </p>
    
    ${reason ? `
    <div style="background-color: #FAF6F1; border-left: 4px solid #8B7355; padding: 16px; margin: 24px 0;">
      <p style="margin: 0; font-style: italic;">
        <strong>Reason:</strong> ${reason}
      </p>
    </div>
    ` : ""}
    
    <p style="margin-bottom: 16px;">
      If you have questions or believe this was in error, please reach out to the site administrators.
    </p>
    
    <p style="margin-bottom: 24px;">
      Thank you for your understanding.
    </p>
    
    <hr style="border: none; border-top: 1px solid #E8E0D5; margin: 32px 0;">
    
    <p style="font-size: 14px; color: #8B7355; text-align: center;">
      ${SITE_NAME}
    </p>
  </div>
</body>
</html>
    `,
  }
}

export function newCommentEmail(params: {
  userName: string
  contentType: "photo" | "video" | "message"
  contentTitle: string
  commenterName: string
  commentText: string
  viewUrl: string
}) {
  const { userName, contentType, contentTitle, commenterName, commentText, viewUrl } = params
  
  return {
    subject: `New comment on your ${contentType} - ${SITE_NAME}`,
    html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: Georgia, serif; line-height: 1.6; color: #5D4E37; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #FAF6F1;">
  <div style="background-color: #FFFFFF; border-radius: 8px; padding: 32px; border: 1px solid #E8E0D5;">
    <h1 style="color: #5D4E37; font-size: 24px; margin-bottom: 24px; font-weight: normal;">
      Hello ${userName},
    </h1>
    
    <p style="margin-bottom: 16px;">
      <strong>${commenterName}</strong> left a comment on your ${contentType} <strong>"${contentTitle}"</strong>.
    </p>
    
    <div style="background-color: #FAF6F1; border-radius: 8px; padding: 16px; margin: 24px 0;">
      <p style="margin: 0; font-style: italic;">
        "${commentText}"
      </p>
    </div>
    
    <div style="text-align: center; margin: 32px 0;">
      <a href="${viewUrl}" style="display: inline-block; background-color: #8B7355; color: #FFFFFF; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-size: 16px;">
        View Comment
      </a>
    </div>
    
    <hr style="border: none; border-top: 1px solid #E8E0D5; margin: 32px 0;">
    
    <p style="font-size: 14px; color: #8B7355; text-align: center;">
      ${SITE_NAME}
    </p>
  </div>
</body>
</html>
    `,
  }
}

export function newHeartEmail(params: {
  userName: string
  contentType: "photo" | "video" | "message" | "comment"
  contentTitle: string
  hearterName: string
  viewUrl: string
}) {
  const { userName, contentType, contentTitle, hearterName, viewUrl } = params
  
  return {
    subject: `${hearterName} hearted your ${contentType} - ${SITE_NAME}`,
    html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: Georgia, serif; line-height: 1.6; color: #5D4E37; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #FAF6F1;">
  <div style="background-color: #FFFFFF; border-radius: 8px; padding: 32px; border: 1px solid #E8E0D5;">
    <div style="text-align: center; margin-bottom: 24px;">
      <span style="display: inline-block; font-size: 48px;">❤️</span>
    </div>
    
    <h1 style="color: #5D4E37; font-size: 24px; margin-bottom: 24px; font-weight: normal; text-align: center;">
      Someone loved your ${contentType}!
    </h1>
    
    <p style="margin-bottom: 16px;">
      Hello ${userName},
    </p>
    
    <p style="margin-bottom: 16px;">
      <strong>${hearterName}</strong> hearted your ${contentType} <strong>"${contentTitle}"</strong>.
    </p>
    
    <div style="text-align: center; margin: 32px 0;">
      <a href="${viewUrl}" style="display: inline-block; background-color: #8B7355; color: #FFFFFF; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-size: 16px;">
        View Your ${contentType.charAt(0).toUpperCase() + contentType.slice(1)}
      </a>
    </div>
    
    <hr style="border: none; border-top: 1px solid #E8E0D5; margin: 32px 0;">
    
    <p style="font-size: 14px; color: #8B7355; text-align: center;">
      ${SITE_NAME}
    </p>
  </div>
</body>
</html>
    `,
  }
}

export function adminFeedbackReceivedEmail(params: {
  feedbackType: "bug" | "suggestion" | "other"
  message: string
  pageUrl?: string | null
  submitterName?: string | null
  submitterEmail?: string | null
  submittedAtIso: string
  adminUrl: string
}) {
  const { feedbackType, message, pageUrl, submitterName, submitterEmail, submittedAtIso, adminUrl } = params
  const typeLabel =
    feedbackType === "bug" ? "Bug Report" : feedbackType === "suggestion" ? "Suggestion" : "Other Feedback"

  return {
    subject: `New ${typeLabel} submitted - ${SITE_NAME}`,
    html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: Georgia, serif; line-height: 1.6; color: #5D4E37; max-width: 640px; margin: 0 auto; padding: 20px; background-color: #FAF6F1;">
  <div style="background-color: #FFFFFF; border-radius: 8px; padding: 28px; border: 1px solid #E8E0D5;">
    <h1 style="color: #5D4E37; font-size: 24px; margin-bottom: 18px; font-weight: normal;">
      New Feedback for Admin Review
    </h1>

    <p style="margin: 0 0 16px 0;">
      <strong>Type:</strong> ${typeLabel}<br/>
      <strong>Submitted:</strong> ${new Date(submittedAtIso).toUTCString()}<br/>
      <strong>From:</strong> ${submitterName || "Anonymous"}${submitterEmail ? ` (${submitterEmail})` : ""}
    </p>

    ${pageUrl ? `<p style="margin: 0 0 16px 0;"><strong>Page:</strong> <a href="${pageUrl}" style="color: #8B7355;">${pageUrl}</a></p>` : ""}

    <div style="background-color: #FAF6F1; border-left: 4px solid #8B7355; padding: 14px 16px; margin: 20px 0;">
      <p style="margin: 0; white-space: pre-wrap;">${message}</p>
    </div>

    <div style="text-align: center; margin: 24px 0 10px;">
      <a href="${adminUrl}" style="display: inline-block; background-color: #8B7355; color: #FFFFFF; text-decoration: none; padding: 12px 20px; border-radius: 6px; font-size: 15px;">
        Open Admin Feedback Queue
      </a>
    </div>

    <hr style="border: none; border-top: 1px solid #E8E0D5; margin: 28px 0 0;">
    <p style="font-size: 13px; color: #8B7355; text-align: center; margin-top: 16px;">
      ${SITE_NAME}
    </p>
  </div>
</body>
</html>
    `,
  }
}

export function contentStatusChangedEmail(params: {
  userName: string
  contentType: "photo" | "video" | "message" | "comment"
  contentTitle: string
  newStatus: "approved" | "rejected" | "pending"
  reason?: string | null
  viewUrl?: string
}) {
  const { userName, contentType, newStatus, contentTitle, reason, viewUrl } = params
  
  const statusMessages = {
    approved: {
      title: "Your content has been approved!",
      message: `Your ${contentType} <strong>"${contentTitle}"</strong> has been approved and is now live.`,
      color: "#4A7C4E",
    },
    rejected: {
      title: "Update on your submission",
      message: `Your ${contentType} <strong>"${contentTitle}"</strong> could not be published at this time.`,
      color: "#9B4E4E",
    },
    pending: {
      title: "Your content is under review",
      message: `Your ${contentType} <strong>"${contentTitle}"</strong> has been moved back to pending review.`,
      color: "#8B7355",
    },
  }
  
  const status = statusMessages[newStatus]
  
  return {
    subject: `${status.title} - ${SITE_NAME}`,
    html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: Georgia, serif; line-height: 1.6; color: #5D4E37; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #FAF6F1;">
  <div style="background-color: #FFFFFF; border-radius: 8px; padding: 32px; border: 1px solid #E8E0D5;">
    <div style="text-align: center; margin-bottom: 24px;">
      <span style="display: inline-block; background-color: ${status.color}; color: #FFFFFF; padding: 6px 16px; border-radius: 16px; font-size: 14px; text-transform: uppercase; letter-spacing: 0.5px;">
        ${newStatus}
      </span>
    </div>
    
    <h1 style="color: #5D4E37; font-size: 24px; margin-bottom: 24px; font-weight: normal; text-align: center;">
      ${status.title}
    </h1>
    
    <p style="margin-bottom: 16px;">
      Hello ${userName},
    </p>
    
    <p style="margin-bottom: 16px;">
      ${status.message}
    </p>
    
    ${reason ? `
    <div style="background-color: #FAF6F1; border-left: 4px solid ${status.color}; padding: 16px; margin: 24px 0;">
      <p style="margin: 0;">
        <strong>Reason:</strong> ${reason}
      </p>
    </div>
    ` : ""}
    
    ${newStatus === "approved" && viewUrl ? `
    <div style="text-align: center; margin: 32px 0;">
      <a href="${viewUrl}" style="display: inline-block; background-color: #8B7355; color: #FFFFFF; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-size: 16px;">
        View Your Content
      </a>
    </div>
    ` : ""}
    
    <hr style="border: none; border-top: 1px solid #E8E0D5; margin: 32px 0;">
    
    <p style="font-size: 14px; color: #8B7355; text-align: center;">
      ${SITE_NAME}
    </p>
  </div>
</body>
</html>
    `,
  }
}
