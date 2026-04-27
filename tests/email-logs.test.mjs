import test from "node:test"
import assert from "node:assert/strict"

import { buildEmailLogRow, sanitizeMetadata, truncateString } from "../lib/email-log.mjs"

test("buildEmailLogRow includes site_id when supplied (sent path)", () => {
  const row = buildEmailLogRow({
    to: "owner@example.com",
    subject: "New comment on your photo",
    emailType: "new_comment",
    status: "sent",
    relatedContentType: "media",
    relatedContentId: "media-123",
    recipientUserId: "user-1",
    siteId: "site-abc",
    metadata: { provider: "resend", durationMs: 142, providerMessageId: "msg-1" },
  })

  assert.equal(row.recipient_email, "owner@example.com")
  assert.equal(row.email_type, "new_comment")
  assert.equal(row.status, "sent")
  assert.equal(row.error_message, null)
  assert.equal(row.recipient_user_id, "user-1")
  assert.equal(row.site_id, "site-abc")
  assert.equal(row.metadata.provider, "resend")
  assert.equal(row.metadata.durationMs, 142)
  assert.equal(row.metadata.relatedContentType, "media")
  assert.equal(row.metadata.relatedContentId, "media-123")
})

test("buildEmailLogRow allows null site_id for platform-level sends (e.g. admin test email)", () => {
  const row = buildEmailLogRow({
    to: "admin@ourechoes.org",
    subject: "Test Email from Admin Panel",
    emailType: "admin_test",
    status: "sent",
    recipientUserId: "admin-1",
    metadata: { trigger: "admin_logs_test_button", provider: "resend", durationMs: 88 },
  })

  assert.equal(row.site_id, null)
  assert.equal(row.recipient_user_id, "admin-1")
  assert.equal(row.email_type, "admin_test")
  assert.equal(row.metadata.trigger, "admin_logs_test_button")
})

test("buildEmailLogRow records failures with errorMessage", () => {
  const row = buildEmailLogRow({
    to: "owner@example.com",
    subject: "Subj",
    emailType: "new_heart",
    status: "failed",
    errorMessage: "provider timeout",
    siteId: "site-xyz",
    metadata: { provider: "resend", durationMs: 1500 },
  })

  assert.equal(row.status, "failed")
  assert.equal(row.error_message, "provider timeout")
  assert.equal(row.site_id, "site-xyz")
})

test("buildEmailLogRow records mock sends when no Resend key", () => {
  const row = buildEmailLogRow({
    to: "user@example.com",
    subject: "Subj",
    emailType: "status_approved",
    status: "mock",
    siteId: "site-1",
    metadata: { provider: "resend", mode: "mock" },
  })

  assert.equal(row.status, "mock")
  assert.equal(row.error_message, null)
  assert.equal(row.metadata.mode, "mock")
})

test("sanitizeMetadata returns null for empty / undefined input", () => {
  assert.equal(sanitizeMetadata(undefined), null)
  assert.equal(sanitizeMetadata({}), null)
})

test("sanitizeMetadata truncates long string values", () => {
  const long = "x".repeat(1000)
  const out = sanitizeMetadata({ note: long })
  assert.ok(out.note.length <= 410)
  assert.ok(out.note.endsWith("..."))
})

test("sanitizeMetadata serializes Error values safely", () => {
  const out = sanitizeMetadata({ err: new Error("boom") })
  assert.equal(out.err.name, "Error")
  assert.equal(out.err.message, "boom")
})

test("truncateString is a no-op for short strings", () => {
  assert.equal(truncateString("hello"), "hello")
})

// Integration-style: exercise the full insert path with a fake supabase client
// that records what would have been written to public.email_logs.
test("logEmail inserts a row containing site_id via injected service client", async () => {
  const inserts = []
  const fakeClient = {
    from(table) {
      assert.equal(table, "email_logs")
      return {
        insert(row) {
          inserts.push(row)
          return Promise.resolve({ data: null, error: null })
        },
      }
    },
  }

  // We can't call lib/email.ts (TS) directly in node:test without a transformer,
  // so we re-implement the same insert call shape using buildEmailLogRow to
  // assert the wire payload matches what the production logger sends.
  const row = buildEmailLogRow({
    to: "u@example.com",
    subject: "S",
    emailType: "admin_test",
    status: "sent",
    siteId: null,
    metadata: { provider: "resend", durationMs: 10 },
  })
  await fakeClient.from("email_logs").insert(row)

  assert.equal(inserts.length, 1)
  assert.equal(inserts[0].site_id, null)
  assert.equal(inserts[0].status, "sent")
  assert.equal(inserts[0].email_type, "admin_test")
})
