import test from "node:test"
import assert from "node:assert/strict"

import {
  contentStatusChangedEmail,
  escapeHtml,
  newCommentEmail,
  newHeartEmail,
} from "../lib/email-templates.mjs"
import {
  buildNotificationViewUrl,
  resolveTenantNotificationOrigin,
} from "../lib/notifications/tenant-view-url.mjs"

test("email-templates: escapes HTML/XSS payloads in all user-supplied fields", () => {
  const payload = `<script>alert("xss")</script> & 'quotes'`
  const escaped = escapeHtml(payload)
  assert.equal(escaped.includes("<script>"), false)
  assert.equal(escaped.includes('"'), false)
  assert.equal(escaped.includes("'"), false)
  assert.match(escaped, /&lt;script&gt;/)
  assert.match(escaped, /&amp;/)

  const statusEmail = contentStatusChangedEmail({
    userName: payload,
    contentType: "photo",
    contentTitle: payload,
    newStatus: "rejected",
    reason: payload,
    viewUrl: "https://peter.ourechoes.org/gallery?x=\"bad\"",
  })
  assert.equal(statusEmail.html.includes("<script>"), false)
  assert.match(statusEmail.html, /&lt;script&gt;/)

  const commentEmail = newCommentEmail({
    userName: payload,
    contentType: "message",
    contentTitle: payload,
    commenterName: payload,
    commentText: payload,
    viewUrl: "https://peter.ourechoes.org/messages",
  })
  assert.equal(commentEmail.html.includes("<script>"), false)
  assert.match(commentEmail.html, /&lt;script&gt;/)

  const heartEmail = newHeartEmail({
    userName: payload,
    contentType: "photo",
    contentTitle: payload,
    hearterName: payload,
    viewUrl: "https://peter.ourechoes.org/gallery",
  })
  assert.equal(heartEmail.html.includes("<script>"), false)
  assert.match(heartEmail.html, /&lt;script&gt;/)
})

test("tenant-view-url: prefers primary custom domain, then subdomain, preserving localhost", () => {
  assert.equal(
    resolveTenantNotificationOrigin({
      siteSlug: "peter",
      primaryCustomDomain: "peter.tudhopenelson.com",
      fallbackSiteUrl: "https://www.ourechoes.org",
    }),
    "https://peter.tudhopenelson.com",
  )

  assert.equal(
    resolveTenantNotificationOrigin({
      siteSlug: "peter",
      primaryCustomDomain: null,
      fallbackSiteUrl: "https://www.ourechoes.org",
    }),
    "https://peter.ourechoes.org",
  )

  assert.equal(
    resolveTenantNotificationOrigin({
      siteSlug: "peter",
      primaryCustomDomain: "peter.tudhopenelson.com",
      fallbackSiteUrl: "http://localhost:3000",
    }),
    "http://localhost:3000",
  )

  assert.equal(
    buildNotificationViewUrl({
      siteSlug: "peter",
      primaryCustomDomain: "peter.tudhopenelson.com",
      fallbackSiteUrl: "https://www.ourechoes.org",
      contentType: "media",
      contentId: "abc-123",
      includeItemQuery: true,
    }),
    "https://peter.tudhopenelson.com/gallery?item=abc-123",
  )
})
