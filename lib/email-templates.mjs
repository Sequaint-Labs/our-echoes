// Pure ESM HTML escaping and transactional email templates.

const DEFAULT_SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME || "OurEchoes"

export function escapeHtml(value) {
  if (value === null || value === undefined) return ""
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function sanitizeSubjectFragment(value) {
  if (value === null || value === undefined) return ""
  return String(value).replace(/[\r\n]+/g, " ").trim()
}

function sanitizeHref(rawUrl) {
  if (typeof rawUrl !== "string") return "#"
  const trimmed = rawUrl.trim()
  if (/^https?:\/\//i.test(trimmed)) {
    return escapeHtml(trimmed)
  }
  return "#"
}

export function contentApprovedEmail(params, siteName = DEFAULT_SITE_NAME) {
  const { userName, contentType, contentTitle, viewUrl } = params
  const safeUserName = escapeHtml(userName)
  const safeContentTitle = escapeHtml(contentTitle)
  const safeSiteName = escapeHtml(siteName)
  const safeViewUrl = sanitizeHref(viewUrl)
  const subjectSite = sanitizeSubjectFragment(siteName)

  return {
    subject: `Your ${contentType} has been approved - ${subjectSite}`,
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
      Good news, ${safeUserName}!
    </h1>
    
    <p style="margin-bottom: 16px;">
      Your ${escapeHtml(contentType)} <strong>"${safeContentTitle}"</strong> has been approved and is now live on the ${safeSiteName} website.
    </p>
    
    <p style="margin-bottom: 24px;">
      Thank you for sharing this memory. Your contribution helps keep their legacy alive.
    </p>
    
    <div style="text-align: center; margin: 32px 0;">
      <a href="${safeViewUrl}" style="display: inline-block; background-color: #8B7355; color: #FFFFFF; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-size: 16px;">
        View Your ${escapeHtml(contentType.charAt(0).toUpperCase() + contentType.slice(1))}
      </a>
    </div>
    
    <hr style="border: none; border-top: 1px solid #E8E0D5; margin: 32px 0;">
    
    <p style="font-size: 14px; color: #8B7355; text-align: center;">
      ${safeSiteName}
    </p>
  </div>
</body>
</html>
    `,
  }
}

export function contentRejectedEmail(params, siteName = DEFAULT_SITE_NAME) {
  const { userName, contentType, contentTitle, reason } = params
  const safeUserName = escapeHtml(userName)
  const safeContentTitle = escapeHtml(contentTitle)
  const safeReason = reason ? escapeHtml(reason) : ""
  const safeSiteName = escapeHtml(siteName)
  const subjectSite = sanitizeSubjectFragment(siteName)

  return {
    subject: `Update on your ${contentType} submission - ${subjectSite}`,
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
      Hello ${safeUserName},
    </h1>
    
    <p style="margin-bottom: 16px;">
      We wanted to let you know that your ${escapeHtml(contentType)} <strong>"${safeContentTitle}"</strong> could not be published at this time.
    </p>
    
    ${safeReason ? `
    <div style="background-color: #FAF6F1; border-left: 4px solid #8B7355; padding: 16px; margin: 24px 0;">
      <p style="margin: 0; font-style: italic;">
        <strong>Reason:</strong> ${safeReason}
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
      ${safeSiteName}
    </p>
  </div>
</body>
</html>
    `,
  }
}

export function newCommentEmail(params, siteName = DEFAULT_SITE_NAME) {
  const { userName, contentType, contentTitle, commenterName, commentText, viewUrl } = params
  const safeUserName = escapeHtml(userName)
  const safeContentTitle = escapeHtml(contentTitle)
  const safeCommenterName = escapeHtml(commenterName)
  const safeCommentText = escapeHtml(commentText)
  const safeSiteName = escapeHtml(siteName)
  const safeViewUrl = sanitizeHref(viewUrl)
  const subjectSite = sanitizeSubjectFragment(siteName)

  return {
    subject: `New comment on your ${contentType} - ${subjectSite}`,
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
      Hello ${safeUserName},
    </h1>
    
    <p style="margin-bottom: 16px;">
      <strong>${safeCommenterName}</strong> left a comment on your ${escapeHtml(contentType)} <strong>"${safeContentTitle}"</strong>.
    </p>
    
    <div style="background-color: #FAF6F1; border-radius: 8px; padding: 16px; margin: 24px 0;">
      <p style="margin: 0; font-style: italic;">
        "${safeCommentText}"
      </p>
    </div>
    
    <div style="text-align: center; margin: 32px 0;">
      <a href="${safeViewUrl}" style="display: inline-block; background-color: #8B7355; color: #FFFFFF; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-size: 16px;">
        View Comment
      </a>
    </div>
    
    <hr style="border: none; border-top: 1px solid #E8E0D5; margin: 32px 0;">
    
    <p style="font-size: 14px; color: #8B7355; text-align: center;">
      ${safeSiteName}
    </p>
  </div>
</body>
</html>
    `,
  }
}

export function newHeartEmail(params, siteName = DEFAULT_SITE_NAME) {
  const { userName, contentType, contentTitle, hearterName, viewUrl } = params
  const safeUserName = escapeHtml(userName)
  const safeContentTitle = escapeHtml(contentTitle)
  const safeHearterName = escapeHtml(hearterName)
  const safeSiteName = escapeHtml(siteName)
  const safeViewUrl = sanitizeHref(viewUrl)
  const subjectHearter = sanitizeSubjectFragment(hearterName)
  const subjectSite = sanitizeSubjectFragment(siteName)

  return {
    subject: `${subjectHearter} hearted your ${contentType} - ${subjectSite}`,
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
      Someone loved your ${escapeHtml(contentType)}!
    </h1>
    
    <p style="margin-bottom: 16px;">
      Hello ${safeUserName},
    </p>
    
    <p style="margin-bottom: 16px;">
      <strong>${safeHearterName}</strong> hearted your ${escapeHtml(contentType)} <strong>"${safeContentTitle}"</strong>.
    </p>
    
    <div style="text-align: center; margin: 32px 0;">
      <a href="${safeViewUrl}" style="display: inline-block; background-color: #8B7355; color: #FFFFFF; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-size: 16px;">
        View Your ${escapeHtml(contentType.charAt(0).toUpperCase() + contentType.slice(1))}
      </a>
    </div>
    
    <hr style="border: none; border-top: 1px solid #E8E0D5; margin: 32px 0;">
    
    <p style="font-size: 14px; color: #8B7355; text-align: center;">
      ${safeSiteName}
    </p>
  </div>
</body>
</html>
    `,
  }
}

export function contentStatusChangedEmail(params, siteName = DEFAULT_SITE_NAME) {
  const { userName, contentType, newStatus, contentTitle, reason, viewUrl } = params
  const safeUserName = escapeHtml(userName)
  const safeContentTitle = escapeHtml(contentTitle)
  const safeContentType = escapeHtml(contentType)
  const safeReason = reason ? escapeHtml(reason) : ""
  const safeSiteName = escapeHtml(siteName)
  const safeViewUrl = viewUrl ? sanitizeHref(viewUrl) : ""
  const subjectSite = sanitizeSubjectFragment(siteName)

  const statusMessages = {
    approved: {
      title: "Your content has been approved!",
      message: `Your ${safeContentType} <strong>"${safeContentTitle}"</strong> has been approved and is now live.`,
      color: "#4A7C4E",
    },
    rejected: {
      title: "Update on your submission",
      message: `Your ${safeContentType} <strong>"${safeContentTitle}"</strong> could not be published at this time.`,
      color: "#9B4E4E",
    },
    pending: {
      title: "Your content is under review",
      message: `Your ${safeContentType} <strong>"${safeContentTitle}"</strong> has been moved back to pending review.`,
      color: "#8B7355",
    },
  }

  const status = statusMessages[newStatus]

  return {
    subject: `${status.title} - ${subjectSite}`,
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
        ${escapeHtml(newStatus)}
      </span>
    </div>
    
    <h1 style="color: #5D4E37; font-size: 24px; margin-bottom: 24px; font-weight: normal; text-align: center;">
      ${status.title}
    </h1>
    
    <p style="margin-bottom: 16px;">
      Hello ${safeUserName},
    </p>
    
    <p style="margin-bottom: 16px;">
      ${status.message}
    </p>
    
    ${safeReason ? `
    <div style="background-color: #FAF6F1; border-left: 4px solid ${status.color}; padding: 16px; margin: 24px 0;">
      <p style="margin: 0;">
        <strong>Reason:</strong> ${safeReason}
      </p>
    </div>
    ` : ""}
    
    ${newStatus === "approved" && safeViewUrl ? `
    <div style="text-align: center; margin: 32px 0;">
      <a href="${safeViewUrl}" style="display: inline-block; background-color: #8B7355; color: #FFFFFF; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-size: 16px;">
        View Your Content
      </a>
    </div>
    ` : ""}
    
    <hr style="border: none; border-top: 1px solid #E8E0D5; margin: 32px 0;">
    
    <p style="font-size: 14px; color: #8B7355; text-align: center;">
      ${safeSiteName}
    </p>
  </div>
</body>
</html>
    `,
  }
}
