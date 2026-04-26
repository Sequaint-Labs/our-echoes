import test from "node:test"
import assert from "node:assert/strict"
import {
  buildReactivationState,
  buildSuspensionState,
  hasPlatformModerationAccess,
  isReactivationReasonCode,
  isSuspensionReasonCode,
} from "../lib/moderation/suspension.mjs"

test("platform owner/admin are authorized for account moderation", () => {
  assert.equal(hasPlatformModerationAccess(["platform_owner"]), true)
  assert.equal(hasPlatformModerationAccess(["platform_admin"]), true)
  assert.equal(hasPlatformModerationAccess(["platform_admin", "memorial_admin"]), true)
})

test("non-platform roles are denied account moderation", () => {
  assert.equal(hasPlatformModerationAccess(["memorial_admin"]), false)
  assert.equal(hasPlatformModerationAccess(["contributor"]), false)
  assert.equal(hasPlatformModerationAccess([]), false)
})

test("suspension transition writes reason code and timestamp", () => {
  const timestamp = "2026-04-26T09:15:00.000Z"
  const nextState = buildSuspensionState({
    timestamp,
    actorId: "moderator-1",
    reasonCode: "abusive_behavior",
    reasonNote: "Repeated abusive comments",
  })

  assert.deepEqual(nextState, {
    is_suspended: true,
    suspended_at: timestamp,
    suspension_reason_code: "abusive_behavior",
    suspension_reason_note: "Repeated abusive comments",
    suspended_by: "moderator-1",
    suspension_updated_at: timestamp,
  })
})

test("reactivation transition clears suspension fields", () => {
  const timestamp = "2026-04-27T10:00:00.000Z"
  assert.deepEqual(buildReactivationState({ timestamp }), {
    is_suspended: false,
    suspended_at: null,
    suspension_reason_code: null,
    suspension_reason_note: null,
    suspended_by: null,
    suspension_updated_at: timestamp,
  })
})

test("reason code guards enforce valid transition inputs", () => {
  assert.equal(isSuspensionReasonCode("abusive_behavior"), true)
  assert.equal(isSuspensionReasonCode("owner_override"), false)
  assert.equal(isReactivationReasonCode("appeal_upheld"), true)
  assert.equal(isReactivationReasonCode("spam"), false)
})

test("invalid suspension reason code throws", () => {
  assert.throws(
    () =>
      buildSuspensionState({
        timestamp: "2026-04-26T09:15:00.000Z",
        actorId: "moderator-1",
        reasonCode: "not_real_code",
      }),
    /Invalid suspension reason code/,
  )
})
