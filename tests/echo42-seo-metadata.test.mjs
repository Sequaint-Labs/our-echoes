import test from "node:test"
import assert from "node:assert/strict"

import {
  buildMemorialMetadata,
  buildPrivacySafeGenericMetadata,
  filterSitemapEligibleSites,
  formatMemorialLifeDates,
  isSiteEligibleForSearchIndexing,
  isSiteSafeForPublicUnfurl,
  resolveSafePortraitUrl,
} from "../lib/seo/memorial-metadata-core.mjs"

const PUBLISHED_PUBLIC_SITE = {
  id: "site-1",
  slug: "john-doe",
  name: "John Doe",
  is_active: true,
  published_at: "2026-10-01T00:00:00Z",
  suspended_at: null,
  deleted_at: null,
  access_mode: "public",
}

const SAMPLE_BASICS = {
  memorialName: "John Doe",
  memorialBirthDate: "1945-03-14",
  memorialDeathDate: "2025-11-02",
  aboutSummary: "Beloved father, teacher, and gardener.",
  heroImageUrl:
    "https://iyxztfezlmxluntvkotn.supabase.co/storage/v1/object/public/memorial-media/u/john.jpg",
}

test("formatMemorialLifeDates formats birth and death ISO dates cleanly", () => {
  assert.equal(formatMemorialLifeDates(SAMPLE_BASICS), "Mar 14, 1945 – Nov 2, 2025")
  assert.equal(formatMemorialLifeDates({ memorialBirthDate: "1945-03-14" }), "Born Mar 14, 1945")
  assert.equal(formatMemorialLifeDates({ memorialDeathDate: "2025-11-02" }), "Remembered Nov 2, 2025")
  assert.equal(formatMemorialLifeDates({}), null)
})

test("resolveSafePortraitUrl prevents SSRF while accepting Supabase storage and OurEchoes HTTPS URLs", () => {
  assert.equal(resolveSafePortraitUrl("/memorial-hero-placeholder.svg"), null)
  assert.equal(resolveSafePortraitUrl("/peter-nelson-hero.png"), null)
  assert.equal(resolveSafePortraitUrl("javascript:alert(1)"), null)
  assert.equal(resolveSafePortraitUrl("http://169.254.169.254/latest/meta-data/"), null)
  assert.equal(resolveSafePortraitUrl("http://127.0.0.1/x.png"), null)
  assert.equal(resolveSafePortraitUrl("https://localhost/hero.jpg"), null)
  assert.equal(resolveSafePortraitUrl("https://evil.example.com/a.jpg"), null)
  assert.equal(resolveSafePortraitUrl("https://user:pass@peter.ourechoes.org/hero.jpg"), null)
  assert.equal(resolveSafePortraitUrl("https://peter.ourechoes.org:8443/hero.jpg"), null)
  assert.equal(
    resolveSafePortraitUrl("https://iyxztfezlmxluntvkotn.supabase.co/storage/v1/object/public/memorial-media/u/hero.jpg"),
    "https://iyxztfezlmxluntvkotn.supabase.co/storage/v1/object/public/memorial-media/u/hero.jpg",
  )
  assert.equal(
    resolveSafePortraitUrl("https://peter.ourechoes.org/portrait.jpg"),
    "https://peter.ourechoes.org/portrait.jpg",
  )
})

test("published public memorial with indexing enabled emits dynamic titles, OG card, and index:true across all routes", () => {
  for (const route of ["/", "/about", "/gallery", "/messages", "/timeline"]) {
    const meta = buildMemorialMetadata({
      route,
      site: PUBLISHED_PUBLIC_SITE,
      basics: SAMPLE_BASICS,
      searchIndexingEnabled: true,
      siteOrigin: "https://john-doe.ourechoes.org",
    })
    assert.match(meta.title, /Celebrating the Life of John Doe \| OurEchoes\.org/)
    assert.deepEqual(meta.robots, { index: true, follow: true })
    assert.equal(
      meta.openGraph.images[0].url,
      "https://john-doe.ourechoes.org/api/og?site=john-doe",
    )
    assert.match(meta.description, /Mar 14, 1945/)
  }
})

test("published public memorial defaults to noindex, nofollow when searchIndexingEnabled is false", () => {
  const meta = buildMemorialMetadata({
    route: "/",
    site: PUBLISHED_PUBLIC_SITE,
    basics: SAMPLE_BASICS,
    searchIndexingEnabled: false,
    siteOrigin: "https://john-doe.ourechoes.org",
  })
  assert.match(meta.title, /Celebrating the Life of John Doe/)
  assert.deepEqual(meta.robots, { index: false, follow: false })
  assert.equal(isSiteSafeForPublicUnfurl(PUBLISHED_PUBLIC_SITE), true)
  assert.equal(isSiteEligibleForSearchIndexing(PUBLISHED_PUBLIC_SITE, false), false)
})

test("unlisted memorial allows link unfurl but is always noindex and excluded from sitemap", () => {
  const unlistedSite = { ...PUBLISHED_PUBLIC_SITE, access_mode: "unlisted" }
  assert.equal(isSiteSafeForPublicUnfurl(unlistedSite), true)
  assert.equal(isSiteEligibleForSearchIndexing(unlistedSite, true), false)

  const meta = buildMemorialMetadata({
    route: "/",
    site: unlistedSite,
    basics: SAMPLE_BASICS,
    searchIndexingEnabled: true,
    siteOrigin: "https://john-doe.ourechoes.org",
  })
  assert.deepEqual(meta.robots, { index: false, follow: false })
  assert.match(meta.title, /Celebrating the Life of John Doe/)
})

test("draft, suspended, deleted, passcode, and members_only sites emit privacy-safe generic metadata without leaking names", () => {
  const privateSites = [
    { ...PUBLISHED_PUBLIC_SITE, published_at: null },
    { ...PUBLISHED_PUBLIC_SITE, suspended_at: "2026-10-05T00:00:00Z" },
    { ...PUBLISHED_PUBLIC_SITE, deleted_at: "2026-10-05T00:00:00Z" },
    { ...PUBLISHED_PUBLIC_SITE, is_active: false },
    { ...PUBLISHED_PUBLIC_SITE, access_mode: "passcode" },
    { ...PUBLISHED_PUBLIC_SITE, access_mode: "members_only" },
  ]

  const expectedGeneric = buildPrivacySafeGenericMetadata()

  for (const site of privateSites) {
    assert.equal(isSiteSafeForPublicUnfurl(site), false)
    assert.equal(isSiteEligibleForSearchIndexing(site, true), false)

    for (const route of ["/", "/about", "/gallery", "/messages", "/timeline"]) {
      const meta = buildMemorialMetadata({
        route,
        site,
        basics: SAMPLE_BASICS,
        searchIndexingEnabled: true,
        siteOrigin: "https://john-doe.ourechoes.org",
      })
      assert.deepEqual(meta, expectedGeneric)
      const serialized = JSON.stringify(meta)
      assert.equal(serialized.includes("John Doe"), false)
      assert.equal(serialized.includes("1945"), false)
      assert.equal(serialized.includes("/api/og"), false)
    }
  }
})

test("filterSitemapEligibleSites includes only available public sites that opted in", () => {
  const sites = [
    PUBLISHED_PUBLIC_SITE,
    { ...PUBLISHED_PUBLIC_SITE, id: "site-unlisted", slug: "unlisted", access_mode: "unlisted" },
    { ...PUBLISHED_PUBLIC_SITE, id: "site-passcode", slug: "pin", access_mode: "passcode" },
    { ...PUBLISHED_PUBLIC_SITE, id: "site-draft", slug: "draft", published_at: null },
    { ...PUBLISHED_PUBLIC_SITE, id: "site-not-opted", slug: "no-opt" },
  ]
  const optedIn = new Set(["site-1", "site-unlisted", "site-passcode", "site-draft"])
  const eligible = filterSitemapEligibleSites(sites, optedIn)
  assert.deepEqual(
    eligible.map((s) => s.id),
    ["site-1"],
  )
})
