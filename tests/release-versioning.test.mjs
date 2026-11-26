import test from "node:test"
import assert from "node:assert/strict"
import {
  parseSemver,
  bumpSemver,
  formatShortSha,
  normalizeDeployEnv,
  formatBuildBadge,
} from "../lib/version/build-info.mjs"

test("parseSemver parses valid X.Y.Z strings and rejects malformed inputs", () => {
  assert.deepEqual(parseSemver("0.2.0"), { major: 0, minor: 2, patch: 0, raw: "0.2.0" })
  assert.deepEqual(parseSemver(" 1.14.3 "), { major: 1, minor: 14, patch: 3, raw: "1.14.3" })
  assert.equal(parseSemver("v0.2.0"), null)
  assert.equal(parseSemver("0.2"), null)
  assert.equal(parseSemver("0.2.0-beta.1"), null)
  assert.equal(parseSemver(""), null)
  assert.equal(parseSemver(null), null)
})

test("bumpSemver increments patch, minor, major, or accepts explicit X.Y.Z", () => {
  assert.equal(bumpSemver("0.1.0", "patch"), "0.1.1")
  assert.equal(bumpSemver("0.1.5", "minor"), "0.2.0")
  assert.equal(bumpSemver("0.2.4", "major"), "1.0.0")
  assert.equal(bumpSemver("0.1.0", "0.2.0"), "0.2.0")
  assert.throws(() => bumpSemver("bad", "patch"), /Invalid current SemVer/)
  assert.throws(() => bumpSemver("0.1.0", "v0.2.0"), /Invalid release target/)
  assert.throws(() => bumpSemver("0.1.0", ""), /Release target/)
})

test("formatShortSha returns lowercase 7-char prefix or 'local'", () => {
  assert.equal(formatShortSha("BD688A295E90A4A90096D8C3A394CCB2033369DF"), "bd688a2")
  assert.equal(formatShortSha("  1234abc  "), "1234abc")
  assert.equal(formatShortSha("short"), "local")
  assert.equal(formatShortSha(""), "local")
  assert.equal(formatShortSha(undefined), "local")
})

test("normalizeDeployEnv collapses runtime values cleanly", () => {
  assert.equal(normalizeDeployEnv("production"), "production")
  assert.equal(normalizeDeployEnv(" preview "), "preview")
  assert.equal(normalizeDeployEnv("development"), "dev")
  assert.equal(normalizeDeployEnv(undefined), "dev")
})

test("formatBuildBadge combines normalized SemVer, short SHA, and environment", () => {
  assert.deepEqual(
    formatBuildBadge({
      version: "0.2.0",
      commitSha: "50d995fb36c907f9a406a57339897a07dd6f97ea",
      deployEnv: "production",
    }),
    {
      versionLabel: "v0.2.0",
      shortSha: "50d995f",
      envLabel: "production",
      summary: "v0.2.0 · 50d995f",
    },
  )

  assert.deepEqual(formatBuildBadge({}), {
    versionLabel: "v0.0.0",
    shortSha: "local",
    envLabel: "dev",
    summary: "v0.0.0 · local",
  })
})
