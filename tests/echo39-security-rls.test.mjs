import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import { evaluateFamilyContentVisibility } from "../lib/authz/family-visibility-core.mjs"
import {
  FAMILY_MEDIA_BUCKET,
  MEMORIAL_MEDIA_BUCKET,
  extractStorageBucketAndPath,
  signFamilyOnlyMediaItemsWithDeps,
} from "../lib/authz/family-media-urls-core.mjs"
import { ensureContributorMembershipWithDeps } from "../app/actions/ensure-contributor-core.mjs"

test("family-visibility: ordinary contributor is denied family_only even with is_unmoderated=true", () => {
  const allowed = evaluateFamilyContentVisibility({
    userId: "u-contrib",
    siteId: "site-1",
    siteMemberships: [
      { site_id: "site-1", role: "contributor", is_family: false, is_unmoderated: true, suspended_at: null },
    ],
  })
  assert.equal(allowed, false)
})

test("family-visibility: suspended family member and suspended profile are denied", () => {
  assert.equal(
    evaluateFamilyContentVisibility({
      userId: "u-fam",
      siteId: "site-1",
      siteMemberships: [
        { site_id: "site-1", role: "contributor", is_family: true, suspended_at: "2026-01-01T00:00:00Z" },
      ],
    }),
    false,
  )
  assert.equal(
    evaluateFamilyContentVisibility({
      userId: "u-fam",
      siteId: "site-1",
      isProfileSuspended: true,
      siteMemberships: [{ site_id: "site-1", role: "memorial_admin", is_family: true, suspended_at: null }],
    }),
    false,
  )
})

test("family-visibility: active is_family, memorial_admin, and active platform_owner/admin are allowed", () => {
  assert.equal(
    evaluateFamilyContentVisibility({
      userId: "u-fam",
      siteId: "site-1",
      siteMemberships: [{ site_id: "site-1", role: "contributor", is_family: true, suspended_at: null }],
    }),
    true,
  )
  assert.equal(
    evaluateFamilyContentVisibility({
      userId: "u-admin",
      siteId: "site-1",
      siteMemberships: [{ site_id: "site-1", role: "memorial_admin", is_family: false, suspended_at: null }],
    }),
    true,
  )
  assert.equal(
    evaluateFamilyContentVisibility({
      userId: "u-plat",
      siteId: "site-1",
      platformMemberships: [{ role: "platform_admin", suspended_at: null }],
    }),
    true,
  )
})

test("family-media-urls: signs family_only in private and legacy buckets, leaves public untouched", async () => {
  const items = [
    {
      id: "m-pub",
      visibility: "public",
      file_url: "https://proj.supabase.co/storage/v1/object/public/memorial-media/u1/pub.jpg",
      thumbnail_url: null,
    },
    {
      id: "m-fam-priv",
      visibility: "family_only",
      file_url: "https://proj.supabase.co/storage/v1/object/public/memorial-family-media/u1/priv.jpg",
      thumbnail_url: "https://proj.supabase.co/storage/v1/object/public/memorial-family-media/u1/priv-thumb.jpg",
    },
    {
      id: "m-fam-legacy",
      visibility: "family_only",
      file_url: "https://proj.supabase.co/storage/v1/object/public/memorial-media/u1/legacy.jpg",
      thumbnail_url: null,
    },
  ]

  const signedCalls = []
  const storageClientFactory = () => ({
    storage: {
      from(bucket) {
        return {
          async createSignedUrl(path, ttl) {
            signedCalls.push({ bucket, path, ttl })
            return { data: { signedUrl: `https://signed.test/${bucket}/${path}?ttl=${ttl}` }, error: null }
          },
        }
      },
    },
  })

  const denied = await signFamilyOnlyMediaItemsWithDeps(items, {
    canViewFamily: false,
    storageClientFactory,
  })
  assert.deepEqual(denied, items)
  assert.equal(signedCalls.length, 0)

  const signed = await signFamilyOnlyMediaItemsWithDeps(items, {
    canViewFamily: true,
    storageClientFactory,
  })
  assert.equal(signed[0].file_url, items[0].file_url)
  assert.equal(
    signed[1].file_url,
    `https://signed.test/${FAMILY_MEDIA_BUCKET}/u1/priv.jpg?ttl=3600`,
  )
  assert.equal(
    signed[1].thumbnail_url,
    `https://signed.test/${FAMILY_MEDIA_BUCKET}/u1/priv-thumb.jpg?ttl=3600`,
  )
  assert.equal(
    signed[2].file_url,
    `https://signed.test/${MEMORIAL_MEDIA_BUCKET}/u1/legacy.jpg?ttl=3600`,
  )
  assert.deepEqual(
    extractStorageBucketAndPath(items[1].file_url),
    { bucket: FAMILY_MEDIA_BUCKET, path: "u1/priv.jpg" },
  )
})

test("ensureContributorMembership: promotes first-time visitor, is idempotent, blocks suspended", async () => {
  const memberships = []
  let profileSuspended = false

  const makeAuth = (uid) => ({
    auth: {
      async getUser() {
        return { data: { user: uid ? { id: uid } : null }, error: null }
      },
    },
  })

  const admin = {
    from(table) {
      if (table === "profiles") {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => ({ data: { is_suspended: profileSuspended }, error: null }),
                }
              },
            }
          },
        }
      }
      if (table === "site_memberships") {
        return {
          select() {
            const filter = {}
            const builder = {
              eq(col, val) {
                filter[col] = val
                return builder
              },
              maybeSingle: async () => {
                const found = memberships.find(
                  (m) => m.site_id === filter.site_id && m.user_id === filter.user_id,
                )
                return { data: found ?? null, error: null }
              },
            }
            return builder
          },
          upsert: async (row) => {
            memberships.push({ ...row, suspended_at: null })
            return { error: null }
          },
        }
      }
      if (table === "sites") {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => ({
                    data: {
                      id: "site-1",
                      is_active: true,
                      suspended_at: null,
                      deleted_at: null,
                      published_at: "2026-01-01T00:00:00Z",
                    },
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
  }

  const r1 = await ensureContributorMembershipWithDeps(
    { authClient: makeAuth("u1"), adminClientFactory: () => admin },
    { userId: "u1", siteId: "site-1" },
  )
  assert.deepEqual(r1, { ok: true, created: true })
  assert.equal(memberships.length, 1)

  const r2 = await ensureContributorMembershipWithDeps(
    { authClient: makeAuth("u1"), adminClientFactory: () => admin },
    { userId: "u1", siteId: "site-1" },
  )
  assert.deepEqual(r2, { ok: true, created: false })
  assert.equal(memberships.length, 1)

  profileSuspended = true
  const r3 = await ensureContributorMembershipWithDeps(
    { authClient: makeAuth("u1"), adminClientFactory: () => admin },
    { userId: "u1", siteId: "site-1" },
  )
  assert.equal(r3.ok, false)
  assert.match(r3.error, /suspended/i)
})

test("SQL migration enforces critical ECHO-39 security invariants", () => {
  const sql = readFileSync(
    resolve("supabase/migrations/20261124193000_echo39_p0_security_and_rls_fixes.sql"),
    "utf8",
  )
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.can_view_family_content/i)
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.can_auto_approve_content/i)
  assert.match(sql, /REVOKE SELECT ON TABLE public\.profiles FROM PUBLIC, anon, authenticated/i)
  assert.match(sql, /REVOKE SELECT \(email\) ON public\.profiles FROM anon, authenticated/i)
  assert.match(sql, /'memorial-family-media',\s*\n\s*'memorial-family-media',\s*\n\s*false/i)

  const suspendedFnIdx = sql.indexOf("CREATE OR REPLACE FUNCTION public.is_profile_suspended")
  const viewFamilyFnIdx = sql.indexOf("CREATE OR REPLACE FUNCTION public.can_view_family_content")
  assert.ok(suspendedFnIdx !== -1 && viewFamilyFnIdx !== -1 && suspendedFnIdx < viewFamilyFnIdx)
  const viewFamilyBody = sql.slice(viewFamilyFnIdx, sql.indexOf("CREATE OR REPLACE FUNCTION public.can_auto_approve_content"))
  assert.match(viewFamilyBody, /NOT public\.is_profile_suspended\(actor_id\)/i)
})
