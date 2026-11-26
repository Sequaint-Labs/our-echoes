import test from "node:test"
import assert from "node:assert/strict"

import { generateQrMatrix, generateQrSvg } from "../lib/qr/qr-svg.mjs"
import { suggestMemorialSlugs } from "../lib/create-flow/slug-suggestions.mjs"
import {
  redeemFamilyInviteWithDeps,
  signFamilyInviteToken,
  verifyFamilyInviteToken,
} from "../lib/invites/family-invite-core.mjs"
import {
  isHeicFile,
  MAX_IMAGE_UPLOAD_BYTES,
  MAX_VIDEO_UPLOAD_BYTES,
  validateMediaFile,
} from "../lib/media/client-image-prep-core.mjs"
import { isVisitorPreviewForSite } from "../lib/tenancy/preview-cookie.ts"

test("QR generator emits valid QR matrix and self-contained SVG", () => {
  const matrix = generateQrMatrix("https://peter.ourechoes.org")
  assert.ok(matrix.size >= 21)
  assert.equal(matrix.modules.length, matrix.size)

  const qr = generateQrSvg("https://peter.ourechoes.org", { pixelSize: 320, margin: 4 })
  assert.match(qr.svg, /^<svg\b/)
  assert.match(qr.svg, /width="320"/)
  assert.match(qr.svg, /viewBox="0 0 \d+ \d+"/)
  assert.throws(() => generateQrMatrix(""), /non-empty/)
})

test("suggestMemorialSlugs generates clean, valid subdomain suggestions", () => {
  const slugs = suggestMemorialSlugs("José-María O'Connor", "2026-03-24")
  assert.equal(slugs.length, 3)
  assert.equal(slugs[0], "jose-maria-oconnor")
  assert.ok(slugs.includes("remembering-jose-maria-oconnor"))
  assert.ok(slugs.includes("jose-maria-oconnor-2026"))
  for (const s of slugs) {
    assert.match(s, /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/)
  }

  assert.deepEqual(suggestMemorialSlugs("   "), [])
})

test("Family invite token signing, verification, rotation, and membership redemption", async () => {
  const secret = "invite-test-secret"
  const tokenV1 = signFamilyInviteToken({ siteId: "site-1", version: 1, secret })
  assert.equal(
    verifyFamilyInviteToken({ token: tokenV1, siteId: "site-1", expectedVersion: 1, secret }),
    true,
  )
  // Rotated version invalidates v1 links
  assert.equal(
    verifyFamilyInviteToken({ token: tokenV1, siteId: "site-1", expectedVersion: 2, secret }),
    false,
  )
  // Wrong site rejects
  assert.equal(
    verifyFamilyInviteToken({ token: tokenV1, siteId: "site-2", expectedVersion: 1, secret }),
    false,
  )

  const memberships = [
    { site_id: "site-1", user_id: "existing-admin", role: "memorial_admin", is_family: false },
  ]
  const site = { id: "site-1", slug: "peter", suspended_at: null, deleted_at: null }

  const makeAdmin = () => ({
    from(table) {
      if (table === "sites") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { ...site }, error: null }),
            }),
          }),
        }
      }
      if (table === "site_settings") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { value: "1" }, error: null }),
              }),
            }),
          }),
        }
      }
      if (table === "site_memberships") {
        return {
          select() {
            const filters = {}
            const b = {
              eq(c, v) {
                filters[c] = v
                return b
              },
              maybeSingle: async () => {
                const row = memberships.find((m) =>
                  Object.entries(filters).every(([k, v]) => m[k] === v),
                )
                return { data: row ? { ...row } : null, error: null }
              },
            }
            return b
          },
          insert: async (row) => {
            memberships.push({ ...row })
            return { error: null }
          },
          update(patch) {
            const filters = {}
            const b = {
              eq(c, v) {
                filters[c] = v
                if ("site_id" in filters && "user_id" in filters) {
                  const row = memberships.find(
                    (m) => m.site_id === filters.site_id && m.user_id === filters.user_id,
                  )
                  if (row) Object.assign(row, patch)
                  return Promise.resolve({ error: null })
                }
                return b
              },
            }
            return b
          },
        }
      }
      throw new Error(`unexpected table ${table}`)
    },
  })

  // Visitor redeems link -> promoted to contributor with is_family=true
  const guestRes = await redeemFamilyInviteWithDeps(
    {
      authClient: { auth: { getUser: async () => ({ data: { user: { id: "guest-1" } } }) } },
      adminClientFactory: makeAdmin,
      secret,
    },
    { siteId: "site-1", token: tokenV1 },
  )
  assert.equal(guestRes.ok, true)
  const guestRow = memberships.find((m) => m.user_id === "guest-1")
  assert.equal(guestRow.role, "contributor")
  assert.equal(guestRow.is_family, true)

  // Existing Memorial Admin redeems link -> keeps memorial_admin role & gains is_family=true
  const adminRes = await redeemFamilyInviteWithDeps(
    {
      authClient: { auth: { getUser: async () => ({ data: { user: { id: "existing-admin" } } }) } },
      adminClientFactory: makeAdmin,
      secret,
    },
    { siteId: "site-1", token: tokenV1 },
  )
  assert.equal(adminRes.ok, true)
  const adminRow = memberships.find((m) => m.user_id === "existing-admin")
  assert.equal(adminRow.role, "memorial_admin")
  assert.equal(adminRow.is_family, true)
})

test("Media validation aligns video cap at 50MB and detects HEIC/HEIF files", () => {
  assert.equal(isHeicFile({ name: "IMG_1024.HEIC", type: "" }), true)
  assert.equal(isHeicFile({ name: "photo.jpg", type: "image/heif" }), true)
  assert.equal(isHeicFile({ name: "photo.jpg", type: "image/jpeg" }), false)

  assert.equal(
    validateMediaFile({ name: "photo.heic", type: "", size: MAX_IMAGE_UPLOAD_BYTES }).ok,
    true,
  )
  assert.equal(
    validateMediaFile({ name: "huge.jpg", type: "image/jpeg", size: MAX_IMAGE_UPLOAD_BYTES + 1 }).ok,
    false,
  )
  assert.equal(
    validateMediaFile({ name: "clip.mp4", type: "video/mp4", size: MAX_VIDEO_UPLOAD_BYTES }).ok,
    true,
  )
  const overVideo = validateMediaFile({
    name: "big-clip.mp4",
    type: "video/mp4",
    size: MAX_VIDEO_UPLOAD_BYTES + 1,
  })
  assert.equal(overVideo.ok, false)
  assert.match(overVideo.error, /50MB/)
})

test("isVisitorPreviewForSite matches active preview slug case-insensitively and rejects others", () => {
  assert.equal(isVisitorPreviewForSite("peter", "peter"), true)
  assert.equal(isVisitorPreviewForSite(" Peter ", "PETER"), true)
  assert.equal(isVisitorPreviewForSite("peter", "other-site"), false)
  assert.equal(isVisitorPreviewForSite(undefined, "peter"), false)
  assert.equal(isVisitorPreviewForSite("peter", null), false)
})
