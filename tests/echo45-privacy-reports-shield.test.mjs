import test from "node:test"
import assert from "node:assert/strict"

import {
  canSubmitPublicContribution,
  evaluateSiteVisitorAccess,
  hashSitePasscode,
  signSitePasscodeCookie,
  updateSitePrivacySettingsWithDeps,
  verifySitePasscode,
  verifySitePasscodeCookie,
} from "../lib/privacy/site-access-core.mjs"
import {
  buildPublicReportSubmissionInput,
  evaluateNewlyPublishedSiteAutoEscalation,
  submitPlatformReportWithDeps,
  updatePlatformReportStatusWithDeps,
} from "../lib/moderation/report-intake-core.mjs"
import {
  isShieldQuarantinedItem,
  screenAndQuarantineSubmissionWithDeps,
  screenSubmissionContent,
  SHIELD_QUARANTINE_PREFIX,
} from "../lib/moderation/content-shield.mjs"
import {
  addOrUpdateSiteMemberWithDeps,
  removeSiteMemberWithDeps,
  suspendSiteMemberWithDeps,
} from "../app/admin/members/site-member-lifecycle.mjs"
import { requestSiteDeletionWithDeps } from "../app/admin/danger-zone/site-self-service.mjs"
import { setPublishStateWithDeps } from "../app/admin/site-setup/publish-state-core.mjs"
import {
  placeSiteDisputeHoldWithDeps,
  releaseSiteDisputeHoldWithDeps,
} from "../app/platform-admin/sites/site-lifecycle.mjs"

function makeAuthClient({ userId, email = null, platformRoles = [], siteRoles = [] }) {
  return {
    auth: {
      async getUser() {
        return { data: { user: userId ? { id: userId, email } : null } }
      },
    },
    from(table) {
      if (table === "platform_memberships") {
        return {
          select() {
            return {
              eq() {
                return Promise.resolve({
                  data: platformRoles.map((role) => ({ role, suspended_at: null })),
                  error: null,
                })
              },
            }
          },
        }
      }
      if (table === "site_memberships") {
        return {
          select() {
            return {
              eq() {
                return {
                  eq() {
                    return Promise.resolve({
                      data: siteRoles.map((role) => ({ role })),
                      error: null,
                    })
                  },
                }
              },
            }
          },
        }
      }
      throw new Error(`unexpected auth table ${table}`)
    },
  }
}

test("site passcode hashing & HMAC cookie signing/verification", () => {
  const hash = hashSitePasscode("2468")
  assert.ok(hash.startsWith("scrypt$"))
  assert.equal(verifySitePasscode("2468", hash), true)
  assert.equal(verifySitePasscode("9999", hash), false)

  const secret = "test-cookie-secret"
  const token = signSitePasscodeCookie({
    siteId: "site-1",
    passcodeHash: hash,
    secret,
    nowMs: 1_000_000,
    ttlMs: 60_000,
  })
  assert.equal(
    verifySitePasscodeCookie({
      token,
      siteId: "site-1",
      passcodeHash: hash,
      secret,
      nowMs: 1_010_000,
    }),
    true,
  )
  // Expired
  assert.equal(
    verifySitePasscodeCookie({
      token,
      siteId: "site-1",
      passcodeHash: hash,
      secret,
      nowMs: 1_100_000,
    }),
    false,
  )
  // Wrong site / tampered passcode hash invalidates existing cookies
  const rotatedHash = hashSitePasscode("1357")
  assert.equal(
    verifySitePasscodeCookie({
      token,
      siteId: "site-1",
      passcodeHash: rotatedHash,
      secret,
      nowMs: 1_010_000,
    }),
    false,
  )
})

test("evaluateSiteVisitorAccess and archive mode permissions", () => {
  assert.equal(
    evaluateSiteVisitorAccess({ site: { access_mode: "passcode" }, hasValidPasscodeCookie: false }).allowed,
    false,
  )
  assert.equal(
    evaluateSiteVisitorAccess({ site: { access_mode: "passcode" }, hasValidPasscodeCookie: true }).allowed,
    true,
  )
  assert.equal(
    evaluateSiteVisitorAccess({ site: { access_mode: "members_only" }, isSiteMember: false }).allowed,
    false,
  )
  assert.equal(
    evaluateSiteVisitorAccess({ site: { access_mode: "members_only" }, isSiteMember: true }).allowed,
    true,
  )

  const closedSite = { contributions_closed: true }
  assert.equal(canSubmitPublicContribution({ site: closedSite }).allowed, false)
  assert.equal(canSubmitPublicContribution({ site: closedSite, isFamily: true }).allowed, true)
  assert.equal(canSubmitPublicContribution({ site: closedSite, isMemorialAdmin: true }).allowed, true)
})

test("updateSitePrivacySettingsWithDeps enforces passcode requirement, non-public noindex, and dispute hold", async () => {
  const site = {
    id: "site-1",
    slug: "peter",
    access_mode: "public",
    access_passcode_hash: null,
    contributions_closed: false,
    backup_steward_email: null,
    dispute_hold_at: null,
  }
  const settingsUpserts = []

  const makeAdmin = () => ({
    from(table) {
      if (table === "sites") {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => ({ data: { ...site }, error: null }),
                }
              },
            }
          },
          update(patch) {
            return {
              eq: async () => {
                Object.assign(site, patch)
                return { error: null }
              },
            }
          },
        }
      }
      if (table === "site_settings") {
        return {
          upsert: async (rows) => {
            settingsUpserts.push(...rows)
            return { error: null }
          },
        }
      }
      throw new Error(`unexpected table ${table}`)
    },
  })

  // Missing passcode fails
  const missingPin = await updateSitePrivacySettingsWithDeps(
    {
      authClient: makeAuthClient({ userId: "admin-1", siteRoles: ["memorial_admin"] }),
      adminClientFactory: makeAdmin,
    },
    {
      siteId: "site-1",
      accessMode: "passcode",
      searchIndexingEnabled: true,
      contributionsClosed: false,
    },
  )
  assert.equal(missingPin.ok, false)
  assert.match(missingPin.error, /passcode/i)

  // Enabling passcode disables searchIndexingEnabled cleanly
  const enabled = await updateSitePrivacySettingsWithDeps(
    {
      authClient: makeAuthClient({ userId: "admin-1", siteRoles: ["memorial_admin"] }),
      adminClientFactory: makeAdmin,
    },
    {
      siteId: "site-1",
      accessMode: "passcode",
      newPasscode: "4829",
      searchIndexingEnabled: true,
      contributionsClosed: true,
      backupStewardEmail: "sister@example.com",
    },
  )
  assert.equal(enabled.ok, true)
  assert.equal(enabled.searchIndexingEnabled, false)
  assert.equal(enabled.contributionsClosed, true)
  assert.equal(enabled.backupStewardEmail, "sister@example.com")
  assert.equal(settingsUpserts.at(-1).value, "false")

  // Dispute hold blocks Memorial Admin edits but allows Platform Admin
  site.dispute_hold_at = "2026-11-24T10:00:00Z"
  const blocked = await updateSitePrivacySettingsWithDeps(
    {
      authClient: makeAuthClient({ userId: "admin-1", siteRoles: ["memorial_admin"] }),
      adminClientFactory: makeAdmin,
    },
    {
      siteId: "site-1",
      accessMode: "public",
      searchIndexingEnabled: false,
      contributionsClosed: false,
    },
  )
  assert.equal(blocked.ok, false)
  assert.match(blocked.error, /dispute hold/i)
})

test("report intake flags living_person_or_fake urgent and auto-escalates >= 3 distinct reports on newly published sites", async () => {
  const reports = []
  const site = {
    id: "site-new",
    slug: "new-site",
    published_at: "2026-11-22T00:00:00Z",
    dispute_hold_at: null,
  }

  const adminClientFactory = () => ({
    from(table) {
      if (table === "sites") {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => ({ data: { ...site }, error: null }),
                }
              },
            }
          },
          update(patch) {
            return {
              eq: async () => {
                Object.assign(site, patch)
                return { error: null }
              },
            }
          },
        }
      }
      if (table === "platform_reports") {
        return {
          select() {
            return {
              eq() {
                return {
                  eq: async () => ({ data: [...reports], error: null }),
                }
              },
            }
          },
          insert(row) {
            const saved = { id: `rep-${reports.length + 1}`, ...row }
            reports.push(saved)
            return {
              select() {
                return {
                  single: async () => ({ data: { id: saved.id, is_urgent: saved.is_urgent }, error: null }),
                }
              },
            }
          },
        }
      }
      throw new Error(`unexpected table ${table}`)
    },
  })

  // First report: living_person_or_fake -> urgent immediately
  const r1 = await submitPlatformReportWithDeps(
    {
      authClient: makeAuthClient({ userId: null }),
      adminClientFactory,
      now: new Date("2026-11-24T12:00:00Z"),
    },
    {
      kind: "abuse_report",
      category: "living_person_or_fake",
      siteId: "site-new",
      reporterEmail: "alice@example.com",
      message: "This person is alive.",
    },
  )
  assert.equal(r1.ok, true)
  assert.equal(r1.isUrgent, true)
  assert.equal(r1.autoHoldApplied, false)

  // Second report from different reporter -> still below 3
  await submitPlatformReportWithDeps(
    {
      authClient: makeAuthClient({ userId: null }),
      adminClientFactory,
      now: new Date("2026-11-24T12:00:00Z"),
    },
    {
      kind: "abuse_report",
      category: "harassment_or_abuse",
      siteId: "site-new",
      reporterEmail: "bob@example.com",
      message: "Fake memorial harassment.",
    },
  )

  // Third distinct reporter -> auto dispute hold applied!
  const r3 = await submitPlatformReportWithDeps(
    {
      authClient: makeAuthClient({ userId: null }),
      adminClientFactory,
      now: new Date("2026-11-24T12:00:00Z"),
    },
    {
      kind: "abuse_report",
      category: "harassment_or_abuse",
      siteId: "site-new",
      reporterEmail: "carol@example.com",
      message: "Please review this page.",
    },
  )
  assert.equal(r3.ok, true)
  assert.equal(r3.isUrgent, true)
  assert.equal(r3.autoHoldApplied, true)
  assert.ok(site.dispute_hold_at)

  // Escalation evaluator ignores older than 7 days
  const oldSiteEsc = evaluateNewlyPublishedSiteAutoEscalation({
    site: { published_at: "2026-01-01T00:00:00Z" },
    existingReports: reports,
    now: new Date("2026-11-24T12:00:00Z"),
  })
  assert.equal(oldSiteEsc.shouldPlaceAutoDisputeHold, false)

  // Non-platform admin cannot update report status
  const forbiddenUpdate = await updatePlatformReportStatusWithDeps(
    {
      authClient: makeAuthClient({ userId: "regular", platformRoles: [] }),
      adminClientFactory,
    },
    { reportId: "rep-1", status: "resolved" },
  )
  assert.equal(forbiddenUpdate.ok, false)
})

test("Content Shield quarantines scam/slur/XSS payloads without false positives on genuine tributes", async () => {
  const clean = screenSubmissionContent({
    title: "Remembering Sunday dinners",
    text: "Peter taught us all how to sail on Lake Geneva. Forever missed by his grandchildren.",
  })
  assert.equal(clean.flagged, false)

  const scam = screenSubmissionContent({
    text: "Claim your free BTC reward now at https://t.me/cryptoscam123",
  })
  assert.equal(scam.flagged, true)
  assert.ok(scam.reasons.includes("scam_or_phishing_pattern"))

  const xss = screenSubmissionContent({ text: "<script>fetch('https://evil.test')</script>" })
  assert.equal(xss.flagged, true)

  assert.equal(
    isShieldQuarantinedItem({ rejection_reason: `${SHIELD_QUARANTINE_PREFIX} Held` }),
    true,
  )
  assert.equal(isShieldQuarantinedItem({ rejection_reason: "Blurry photo" }), false)

  const updates = []
  const insertedReports = []
  const storedRows = {
    messages: {
      "msg-99": {
        id: "msg-99",
        site_id: "site-1",
        user_id: "troll-1",
        status: "approved",
        title: "Urgent",
        content: "Connect your wallet seed phrase immediately for guaranteed profit",
      },
      "msg-clean": {
        id: "msg-clean",
        site_id: "site-1",
        user_id: "victim-1",
        status: "approved",
        title: "Fond memory",
        content: "We will always remember his kindness.",
      },
    },
    comments: {
      "cmt-1": {
        id: "cmt-1",
        site_id: "site-1",
        user_id: "troll-2",
        status: "approved",
        comment_text: "Claim your free BTC reward via https://t.me/scamchannel",
      },
    },
  }

  const shieldAdminFactory = () => ({
    from(table) {
      if (table === "messages" || table === "comments") {
        return {
          select() {
            return {
              eq(_col, id) {
                return {
                  maybeSingle: async () => ({ data: storedRows[table][id] ?? null, error: null }),
                }
              },
            }
          },
          update(patch) {
            return {
              eq: async (_c, id) => {
                updates.push({ table, id, patch })
                return { error: null }
              },
            }
          },
        }
      }
      if (table === "platform_reports") {
        return {
          insert: async (row) => {
            insertedReports.push(row)
            return { error: null }
          },
        }
      }
      throw new Error(`unexpected table ${table}`)
    },
  })

  // Unauthenticated caller cannot reject arbitrary content
  const unauthResult = await screenAndQuarantineSubmissionWithDeps(
    { adminClientFactory: shieldAdminFactory },
    {
      siteId: "site-1",
      contentType: "message",
      contentId: "msg-clean",
      text: "Connect your wallet seed phrase immediately for guaranteed profit",
      authorUserId: null,
    },
  )
  assert.equal(unauthResult.quarantined, false)
  assert.equal(updates.length, 0)

  // Non-owner cannot reject another user's clean content
  const nonOwnerResult = await screenAndQuarantineSubmissionWithDeps(
    { adminClientFactory: shieldAdminFactory },
    {
      siteId: "site-1",
      contentType: "message",
      contentId: "msg-clean",
      text: "Connect your wallet seed phrase immediately for guaranteed profit",
      authorUserId: "troll-1",
    },
  )
  assert.equal(nonOwnerResult.quarantined, false)
  assert.equal(updates.length, 0)

  // Owner with clean stored text cannot trigger quarantine via client-supplied text
  const cleanStoredResult = await screenAndQuarantineSubmissionWithDeps(
    { adminClientFactory: shieldAdminFactory },
    {
      siteId: "site-1",
      contentType: "message",
      contentId: "msg-clean",
      text: "Connect your wallet seed phrase immediately for guaranteed profit",
      authorUserId: "victim-1",
    },
  )
  assert.equal(cleanStoredResult.quarantined, false)
  assert.equal(updates.length, 0)

  // Owner's abusive stored message is quarantined
  const quarantineResult = await screenAndQuarantineSubmissionWithDeps(
    { adminClientFactory: shieldAdminFactory },
    {
      siteId: "site-1",
      contentType: "message",
      contentId: "msg-99",
      authorUserId: "troll-1",
    },
  )

  assert.equal(quarantineResult.quarantined, true)
  assert.equal(updates.length, 1)
  assert.equal(updates[0].table, "messages")
  assert.equal(updates[0].patch.status, "rejected")
  assert.ok(updates[0].patch.rejection_reason.startsWith(SHIELD_QUARANTINE_PREFIX))
  assert.equal(insertedReports.length, 1)
  assert.equal(insertedReports[0].category, "shield_quarantine")
  assert.equal(insertedReports[0].is_urgent, true)

  // Owner's abusive stored comment also writes SHIELD_QUARANTINE_PREFIX rejection_reason
  const commentQuarantineResult = await screenAndQuarantineSubmissionWithDeps(
    { adminClientFactory: shieldAdminFactory },
    {
      siteId: "site-1",
      contentType: "comment",
      contentId: "cmt-1",
      authorUserId: "troll-2",
    },
  )
  assert.equal(commentQuarantineResult.quarantined, true)
  assert.equal(updates.length, 2)
  assert.equal(updates[1].table, "comments")
  assert.equal(updates[1].patch.status, "rejected")
  assert.ok(updates[1].patch.rejection_reason.startsWith(SHIELD_QUARANTINE_PREFIX))
})

test("anonymous single-fingerprint report flood does not auto-hold, and unsafe pageUrl schemes are stripped", async () => {
  const reports = []
  const site = {
    id: "site-anon",
    slug: "anon-site",
    published_at: "2026-11-23T00:00:00Z",
    dispute_hold_at: null,
  }
  const adminClientFactory = () => ({
    from(table) {
      if (table === "sites") {
        return {
          select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { ...site }, error: null }) }) }),
          update: (patch) => ({
            eq: async () => {
              Object.assign(site, patch)
              return { error: null }
            },
          }),
        }
      }
      if (table === "platform_reports") {
        return {
          select: () => ({ eq: () => ({ eq: async () => ({ data: [...reports], error: null }) }) }),
          insert: (row) => {
            const saved = { id: `rep-${reports.length + 1}`, ...row }
            reports.push(saved)
            return {
              select: () => ({
                single: async () => ({ data: { id: saved.id, is_urgent: saved.is_urgent }, error: null }),
              }),
            }
          },
        }
      }
      throw new Error(`unexpected table ${table}`)
    },
  })

  for (let i = 0; i < 3; i += 1) {
    const r = await submitPlatformReportWithDeps(
      {
        authClient: makeAuthClient({ userId: null }),
        adminClientFactory,
        now: new Date("2026-11-24T12:00:00Z"),
      },
      {
        kind: "abuse_report",
        category: "harassment_or_abuse",
        siteId: "site-anon",
        reporterFingerprint: "same-anon-fp",
        pageUrl: i === 0 ? "javascript:alert(1)" : "data:text/html,<script>alert(1)</script>",
        message: `Anonymous report ${i + 1}`,
      },
    )
    assert.equal(r.ok, true)
    assert.equal(r.autoHoldApplied, false)
  }

  assert.equal(site.dispute_hold_at, null)
  assert.equal(reports[0].page_url, null)
  assert.equal(reports[1].page_url, null)
})

test("Primary Steward protection and Dispute Hold enforcement across member lifecycle, deletion, and publish state", async () => {
  const site = {
    id: "site-1",
    slug: "peter",
    name: "Peter",
    created_by: "steward-1",
    published_at: "2026-10-01T00:00:00Z",
    suspended_at: null,
    deleted_at: null,
    dispute_hold_at: null,
    dispute_hold_reason: null,
    dispute_hold_by: null,
  }
  const memberships = [
    { site_id: "site-1", user_id: "steward-1", role: "memorial_admin", suspended_at: null },
    { site_id: "site-1", user_id: "coadmin-2", role: "memorial_admin", suspended_at: null },
  ]

  const makeAdmin = () => ({
    from(table) {
      if (table === "sites") {
        return {
          select() {
            return {
              eq: () => ({
                maybeSingle: async () => ({ data: { ...site }, error: null }),
              }),
            }
          },
          update(patch) {
            return {
              eq: async () => {
                Object.assign(site, patch)
                return { error: null }
              },
            }
          },
        }
      }
      if (table === "site_memberships") {
        return {
          select() {
            const filters = {}
            const builder = {
              eq(c, v) {
                filters[c] = v
                return builder
              },
              maybeSingle: async () => {
                const match = memberships.find((m) =>
                  Object.entries(filters).every(([k, v]) => m[k] === v),
                )
                return { data: match ? { ...match } : null, error: null }
              },
            }
            return builder
          },
          update(patch) {
            return {
              eq() {
                return {
                  eq: async () => ({ error: null, patch }),
                }
              },
            }
          },
          delete() {
            return {
              eq() {
                return {
                  eq: async () => ({ error: null }),
                }
              },
            }
          },
        }
      }
      if (table === "site_activity_log") {
        return { insert: async () => ({ error: null }) }
      }
      throw new Error(`unexpected table ${table}`)
    },
  })

  // Co-admin cannot remove, demote, or suspend Primary Steward
  const removeRes = await removeSiteMemberWithDeps(
    {
      authClient: makeAuthClient({ userId: "coadmin-2" }),
      adminClientFactory: makeAdmin,
    },
    { siteId: "site-1", targetUserId: "steward-1" },
  )
  assert.equal(removeRes.ok, false)
  assert.match(removeRes.error, /Primary Steward/)

  const demoteRes = await addOrUpdateSiteMemberWithDeps(
    {
      authClient: makeAuthClient({ userId: "coadmin-2" }),
      adminClientFactory: makeAdmin,
    },
    { siteId: "site-1", targetUserId: "steward-1", role: "contributor" },
  )
  assert.equal(demoteRes.ok, false)
  assert.match(demoteRes.error, /Primary Steward/)

  const suspendRes = await suspendSiteMemberWithDeps(
    {
      authClient: makeAuthClient({ userId: "coadmin-2" }),
      adminClientFactory: makeAdmin,
    },
    { siteId: "site-1", targetUserId: "steward-1" },
  )
  assert.equal(suspendRes.ok, false)
  assert.match(suspendRes.error, /Primary Steward/)

  // Platform Admin places Dispute Hold -> published_at stays intact (memories online!)
  const holdRes = await placeSiteDisputeHoldWithDeps(
    {
      authClient: makeAuthClient({ userId: "plat-1", platformRoles: ["platform_admin"] }),
      adminClientFactory: makeAdmin,
    },
    { siteId: "site-1", reason: "Verifying next-of-kin" },
  )
  assert.equal(holdRes.ok, true)
  assert.ok(site.dispute_hold_at)
  assert.equal(site.published_at, "2026-10-01T00:00:00Z")
  assert.equal(site.suspended_at, null)

  // Under Dispute Hold, Memorial Admin cannot unpublish or request deletion
  const unpubBlocked = await setPublishStateWithDeps(
    {
      authClient: makeAuthClient({ userId: "coadmin-2", siteRoles: ["memorial_admin"] }),
      adminClientFactory: makeAdmin,
    },
    { siteId: "site-1", desiredState: "unpublished" },
  )
  assert.equal(unpubBlocked.ok, false)
  assert.match(unpubBlocked.error, /dispute hold/i)

  const deleteBlocked = await requestSiteDeletionWithDeps(
    {
      authClient: makeAuthClient({ userId: "coadmin-2", siteRoles: ["memorial_admin"] }),
      adminClientFactory: makeAdmin,
    },
    {
      siteId: "site-1",
      slugConfirmation: "peter",
      attestations: { iAmTheOwner: true, understandPermanent: true, exportedIfNeeded: true },
    },
  )
  assert.equal(deleteBlocked.ok, false)
  assert.match(deleteBlocked.error, /dispute hold/i)

  // Platform Admin can release Dispute Hold
  const releaseRes = await releaseSiteDisputeHoldWithDeps(
    {
      authClient: makeAuthClient({ userId: "plat-1", platformRoles: ["platform_admin"] }),
      adminClientFactory: makeAdmin,
    },
    { siteId: "site-1", note: "Resolved" },
  )
  assert.equal(releaseRes.ok, true)
  assert.equal(site.dispute_hold_at, null)

  // Under Dispute Hold, inviting a brand-new email rejects BEFORE creating auth user/profile
  site.dispute_hold_at = "2026-11-24T12:00:00Z"
  let createUserCalls = 0
  const holdMemberAdmin = () => ({
    ...makeAdmin(),
    auth: {
      admin: {
        listUsers: async () => ({ data: { users: [] }, error: null }),
        createUser: async () => {
          createUserCalls += 1
          return { data: { user: { id: "new-user" } }, error: null }
        },
      },
    },
  })
  const inviteBlocked = await addOrUpdateSiteMemberWithDeps(
    {
      authClient: makeAuthClient({ userId: "coadmin-2", siteRoles: ["memorial_admin"] }),
      adminClientFactory: holdMemberAdmin,
    },
    { siteId: "site-1", email: "new-person@example.com", fullName: "New Person", role: "contributor" },
  )
  assert.equal(inviteBlocked.ok, false)
  assert.match(inviteBlocked.error, /dispute hold/i)
  assert.equal(createUserCalls, 0)
})

test("anonymous fingerprint deduplicates distinct fake emails and public intake strips spoofed urgency/metadata", async () => {
  const sanitized = buildPublicReportSubmissionInput(
    {
      kind: "abuse_report",
      category: "shield_quarantine",
      message: "Attempted spoof",
      reporterEmail: "spoof@example.com",
      isUrgent: true,
      metadata: { source: "moderation_shield" },
    },
    { reporterFingerprint: "fp-same-browser" },
  )
  assert.equal(sanitized.category, "other")
  assert.equal("isUrgent" in sanitized, false)
  assert.equal("metadata" in sanitized, false)
  assert.equal(sanitized.reporterFingerprint, "fp-same-browser")

  const reports = []
  const site = {
    id: "site-fp-test",
    slug: "fp-test",
    published_at: "2026-11-23T00:00:00Z",
    dispute_hold_at: null,
  }
  const adminFactory = () => ({
    from(table) {
      if (table === "sites") {
        return {
          select() {
            return {
              eq() {
                return { maybeSingle: async () => ({ data: site, error: null }) }
              },
            }
          },
          update(patch) {
            return {
              eq: async () => {
                Object.assign(site, patch)
                return { error: null }
              },
            }
          },
        }
      }
      if (table === "platform_reports") {
        return {
          select() {
            return {
              eq() {
                return { eq: async () => ({ data: [...reports], error: null }) }
              },
            }
          },
          insert(row) {
            const saved = { id: `rep-${reports.length + 1}`, ...row }
            reports.push(saved)
            return {
              select() {
                return {
                  single: async () => ({
                    data: { id: saved.id, is_urgent: saved.is_urgent },
                    error: null,
                  }),
                }
              },
            }
          },
        }
      }
      throw new Error(`unexpected table ${table}`)
    },
  })

  for (const email of ["one@example.com", "two@example.com", "three@example.com"]) {
    const res = await submitPlatformReportWithDeps(
      {
        authClient: makeAuthClient({ userId: null }),
        adminClientFactory: adminFactory,
        now: new Date("2026-11-24T12:00:00Z"),
      },
      buildPublicReportSubmissionInput(
        {
          kind: "abuse_report",
          category: "harassment_or_abuse",
          siteId: "site-fp-test",
          reporterEmail: email,
          message: "Repeated report from one anonymous browser.",
          isUrgent: true,
        },
        { reporterFingerprint: "fp-same-browser" },
      ),
    )
    assert.equal(res.ok, true)
    assert.equal(res.isUrgent, false)
    assert.equal(res.autoHoldApplied, false)
  }
  assert.equal(site.dispute_hold_at, null)
})
