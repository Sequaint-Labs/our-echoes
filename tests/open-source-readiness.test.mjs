import test from "node:test"
import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { ORIGIN_STORY_DEFAULTS } from "../lib/platform-settings/origin-story-core.mjs"

const ROOT = resolve(import.meta.dirname, "..")

function readRoot(relPath) {
  return readFileSync(resolve(ROOT, relPath), "utf8")
}

test("repository includes GNU AGPL v3.0 LICENSE and matching package metadata", () => {
  const license = readRoot("LICENSE")
  assert.match(license, /^[\s]*GNU AFFERO GENERAL PUBLIC LICENSE/)
  assert.match(license, /Version 3, 19 November 2007/)

  const pkg = JSON.parse(readRoot("package.json"))
  assert.equal(pkg.license, "AGPL-3.0-only")
  assert.equal(pkg.homepage, "https://www.ourechoes.org")
  assert.equal(pkg.repository?.url, "git+https://github.com/Sequaint-Labs/our-echoes.git")
})

test("open-source community and security files exist without v0 boilerplate", () => {
  const readme = readRoot("README.md")
  assert.match(readme, /<a id="readme-top"><\/a>/)
  assert.match(readme, /OurEchoes\.org/)
  assert.match(readme, /AGPL-3\.0/)
  assert.doesNotMatch(readme, /Memorial Owner/)
  assert.doesNotMatch(readme, /v0\.app\/chat\/projects\//)
  assert.doesNotMatch(readme, /^# peter-nelson-memorial/m)

  for (const file of [
    "CONTRIBUTING.md",
    "SECURITY.md",
    "CODE_OF_CONDUCT.md",
    "docs/assets/logo.svg",
    "docs/assets/ourechoes-hero.png",
    ".github/ISSUE_TEMPLATE/config.yml",
    ".github/ISSUE_TEMPLATE/bug_report.yml",
    ".github/ISSUE_TEMPLATE/feature_request.yml",
    ".github/pull_request_template.md",
  ]) {
    assert.equal(existsSync(resolve(ROOT, file)), true, `${file} must exist`)
  }
})

test("non-OSS, unused legacy hero, and duplicate lockfiles are removed", () => {
  assert.equal(existsSync(resolve(ROOT, "docs/consulting-terms-and-conditions.md")), false)
  assert.equal(existsSync(resolve(ROOT, "package-lock.json")), false)
  assert.equal(existsSync(resolve(ROOT, "public/peter-nelson-hero.png")), false)
  assert.equal(existsSync(resolve(ROOT, "scripts/test-placeholder.mjs")), false)
})

test(".env.example uses neutral analytics placeholders and documents Turnstile", () => {
  const envExample = readRoot(".env.example")
  assert.doesNotMatch(envExample, /GTM-N88J8PK4/)
  assert.doesNotMatch(envExample, /G-VYVDZF3Q0M/)
  assert.match(envExample, /TURNSTILE_SECRET_KEY=/)
  assert.match(envExample, /RESEND_FROM_EMAIL=/)
})

test("ORIGIN_STORY_DEFAULTS keeps Paragraph 1 matching homeExcerpt and covers open source", () => {
  assert.equal(
    ORIGIN_STORY_DEFAULTS.storyBody.startsWith(ORIGIN_STORY_DEFAULTS.homeExcerpt),
    true,
    "storyBody Paragraph 1 must match homeExcerpt for OriginStoryModule deduplication",
  )
  assert.match(ORIGIN_STORY_DEFAULTS.storyBody, /open source/i)
  assert.match(ORIGIN_STORY_DEFAULTS.storyBody, /AGPL/i)
  assert.match(ORIGIN_STORY_DEFAULTS.lightReference, /open source/i)
})
