import test from "node:test"
import assert from "node:assert/strict"

import {
  PETER_CANONICAL_GALLERY_LINK,
  PETER_LOCALHOST_GALLERY_LINK,
  buildPeterSiteSettingsRows,
  buildPeterTargetStoragePath,
  buildUserIdRemap,
  extractSourceStoragePath,
  remapRowForTargetSite,
  rewritePeterMessageContent,
} from "../lib/migration/peter-migration-core.mjs"

test("peter-migration: rewrites hardcoded localhost gallery link inside The Time Has Come", () => {
  const input = `Please look at this photo: ${PETER_LOCALHOST_GALLERY_LINK} and remember him.`
  const out = rewritePeterMessageContent(input)
  assert.equal(out.includes("localhost:3000"), false)
  assert.equal(out.includes(PETER_CANONICAL_GALLERY_LINK), true)
})

test("peter-migration: normalizes storage paths idempotently under peter/", () => {
  assert.equal(buildPeterTargetStoragePath("user-1/photo.jpg"), "peter/user-1/photo.jpg")
  assert.equal(buildPeterTargetStoragePath("peter/user-1/photo.jpg"), "peter/user-1/photo.jpg")
  assert.equal(
    extractSourceStoragePath(
      "https://ezubarddysizekmvlrzz.supabase.co/storage/v1/object/public/memorial-media/u1/pic.jpg",
    ),
    "u1/pic.jpg",
  )
})

test("peter-migration: buildUserIdRemap reuses existing target UUIDs by email and preserves new ones", () => {
  const { userIdMap, missingUsers } = buildUserIdRemap(
    [
      { id: "src-bryan", email: "Bryan@Example.com" },
      { id: "src-elaine", email: "elaine@example.com" },
    ],
    [{ id: "tgt-bryan", email: "bryan@example.com" }],
  )
  assert.equal(userIdMap.get("src-bryan"), "tgt-bryan")
  assert.equal(userIdMap.get("src-elaine"), "src-elaine")
  assert.equal(missingUsers.length, 1)
  assert.equal(missingUsers[0].id, "src-elaine")
})

test("peter-migration: remapRowForTargetSite updates site_id, user_id, urls, and message content", () => {
  const row = remapRowForTargetSite(
    {
      id: "msg-1",
      site_id: "old-site",
      user_id: "src-bryan",
      file_url: "https://src/storage/v1/object/public/memorial-media/u1/a.jpg",
      thumbnail_url: null,
      content: `See ${PETER_LOCALHOST_GALLERY_LINK}`,
    },
    {
      siteId: "tgt-peter-site",
      userIdMap: new Map([["src-bryan", "tgt-bryan"]]),
      urlMap: new Map([
        [
          "https://src/storage/v1/object/public/memorial-media/u1/a.jpg",
          "https://tgt/storage/v1/object/public/memorial-media/peter/u1/a.jpg",
        ],
      ]),
    },
  )
  assert.equal(row.site_id, "tgt-peter-site")
  assert.equal(row.user_id, "tgt-bryan")
  assert.equal(row.file_url, "https://tgt/storage/v1/object/public/memorial-media/peter/u1/a.jpg")
  assert.equal(row.content, `See ${PETER_CANONICAL_GALLERY_LINK}`)
})

test("peter-migration: buildPeterSiteSettingsRows includes all required Peter parity fields", () => {
  const rows = buildPeterSiteSettingsRows({
    siteId: "site-peter",
    heroImageUrl: "https://tgt/hero.png",
    aboutImageUrl: "https://tgt/about.png",
  })
  const byKey = Object.fromEntries(rows.map((r) => [r.key, r.value]))
  assert.equal(byKey.memorial_name, "Peter Norman Tudhope Nelson")
  assert.equal(byKey.memorial_birth_date, "1952-06-14")
  assert.equal(byKey.memorial_death_date, "2026-03-24")
  assert.equal(byKey.hero_image_url, "https://tgt/hero.png")
  assert.equal(byKey.about_image_url, "https://tgt/about.png")
  assert.equal(byKey.about_poem_title, "Build Me a Son")
  assert.equal(byKey.about_poem_attribution, "General Douglas MacArthur")
  assert.match(byKey.about_poem_body, /Build me a son, O Lord/)
  assert.match(byKey.about_family_note, /Elaine/)
  assert.match(byKey.about_service_details, /The Riverside Manor/)
  assert.equal(
    byKey.footer_tribute_line,
    "A tribute by Elaine, Bryan, Nadine, and John. Made with love.",
  )
})
