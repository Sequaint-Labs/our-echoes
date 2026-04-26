import test from "node:test"
import assert from "node:assert/strict"
import { getPlatformRolesForUser } from "../lib/authz/memberships.ts"

function createQueryResponse(result) {
  return Promise.resolve(result)
}

function createSupabaseStub({ platformMemberships, profile }) {
  return {
    from(table) {
      return {
        select() {
          return {
            eq(column, value) {
              if (table === "platform_memberships" && column === "user_id") {
                assert.equal(value, "user-1")
                return createQueryResponse({
                  data: platformMemberships.data,
                  error: platformMemberships.error ?? null,
                })
              }

              if (table === "profiles" && column === "id") {
                assert.equal(value, "user-1")
                return {
                  maybeSingle() {
                    return createQueryResponse({
                      data: profile.data,
                      error: profile.error ?? null,
                    })
                  },
                }
              }

              throw new Error(`Unexpected query for ${table}.${column}`)
            },
          }
        },
      }
    },
  }
}

test("returns canonical platform memberships when present", async () => {
  const supabase = createSupabaseStub({
    platformMemberships: {
      data: [{ role: "platform_admin" }],
    },
    profile: {
      data: { is_admin: false },
    },
  })

  const roles = await getPlatformRolesForUser(supabase, "user-1")
  assert.deepEqual(roles, ["platform_admin"])
})

test("falls back to legacy profile flag when no membership rows exist", async () => {
  const supabase = createSupabaseStub({
    platformMemberships: {
      data: [],
    },
    profile: {
      data: { is_admin: true },
    },
  })

  const roles = await getPlatformRolesForUser(supabase, "user-1")
  assert.deepEqual(roles, ["platform_admin"])
})
