import test from "node:test"
import assert from "node:assert/strict"

import { setDonationTestFlagWithDeps } from "../app/platform-admin/donations/test-flag-core.mjs"

function makeAuthClient({ userId, platformRoles = [] }) {
  return {
    auth: {
      async getUser() {
        return { data: { user: userId ? { id: userId } : null } }
      },
    },
    from(table) {
      if (table !== "platform_memberships") throw new Error(`unexpected table ${table}`)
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
    },
  }
}

function makeAdminClient({ intent, receipt } = {}) {
  const state = {
    intent: intent ? { ...intent } : null,
    receipt: receipt ? { ...receipt } : null,
    intentUpdates: 0,
    receiptUpdates: 0,
  }

  return {
    state,
    from(table) {
      if (table === "donation_intents") {
        return {
          select() {
            return {
              eq(_col, value) {
                return {
                  maybeSingle() {
                    if (!state.intent || state.intent.id !== value) {
                      return Promise.resolve({ data: null, error: null })
                    }
                    return Promise.resolve({ data: { ...state.intent }, error: null })
                  },
                }
              },
            }
          },
          update(patch) {
            return {
              eq(_col, value) {
                if (state.intent && state.intent.id === value) {
                  state.intent = { ...state.intent, ...patch }
                  state.intentUpdates += 1
                }
                return Promise.resolve({ error: null })
              },
            }
          },
        }
      }

      if (table === "donation_receipts") {
        return {
          update(patch) {
            return {
              eq(_col, value) {
                if (state.receipt && state.receipt.donation_intent_id === value) {
                  state.receipt = { ...state.receipt, ...patch }
                  state.receiptUpdates += 1
                }
                return Promise.resolve({ error: null })
              },
            }
          },
        }
      }

      throw new Error(`unexpected table ${table}`)
    },
  }
}

test("setDonationTestFlagWithDeps rejects unauthenticated requests", async () => {
  const result = await setDonationTestFlagWithDeps(
    {
      authClient: makeAuthClient({ userId: null }),
      adminClientFactory: () => makeAdminClient(),
    },
    { donationIntentId: "intent-1", isTest: true },
  )

  assert.equal(result.ok, false)
  assert.match(result.error, /signed in/i)
})

test("setDonationTestFlagWithDeps rejects non-platform users", async () => {
  const result = await setDonationTestFlagWithDeps(
    {
      authClient: makeAuthClient({ userId: "user-1", platformRoles: [] }),
      adminClientFactory: () => makeAdminClient(),
    },
    { donationIntentId: "intent-1", isTest: true },
  )

  assert.equal(result.ok, false)
  assert.match(result.error, /permission/i)
})

test("setDonationTestFlagWithDeps updates intent and receipt", async () => {
  const admin = makeAdminClient({
    intent: { id: "intent-1", is_test: false },
    receipt: { donation_intent_id: "intent-1", is_test: false },
  })
  const result = await setDonationTestFlagWithDeps(
    {
      authClient: makeAuthClient({ userId: "user-1", platformRoles: ["platform_admin"] }),
      adminClientFactory: () => admin,
    },
    { donationIntentId: "intent-1", isTest: true },
  )

  assert.equal(result.ok, true)
  assert.equal(result.changed, true)
  assert.equal(admin.state.intent?.is_test, true)
  assert.equal(admin.state.receipt?.is_test, true)
  assert.equal(admin.state.intentUpdates, 1)
  assert.equal(admin.state.receiptUpdates, 1)
})

test("setDonationTestFlagWithDeps is idempotent", async () => {
  const admin = makeAdminClient({
    intent: { id: "intent-1", is_test: true },
    receipt: { donation_intent_id: "intent-1", is_test: true },
  })
  const result = await setDonationTestFlagWithDeps(
    {
      authClient: makeAuthClient({ userId: "user-1", platformRoles: ["platform_owner"] }),
      adminClientFactory: () => admin,
    },
    { donationIntentId: "intent-1", isTest: true },
  )

  assert.equal(result.ok, true)
  assert.equal(result.changed, false)
  assert.equal(admin.state.intentUpdates, 0)
  assert.equal(admin.state.receiptUpdates, 0)
})
