#!/usr/bin/env node

/**
 * Prepare a versioned staging -> main production release.
 *
 * Usage:
 *   node scripts/ops/prepare-release.mjs <patch|minor|major|X.Y.Z> [--dry-run] [--open-pr] [--allow-branch]
 */

import { execFileSync, spawnSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import process from "node:process"
import { bumpSemver } from "../../lib/version/build-info.mjs"

function git(args, { allowFail = false } = {}) {
  try {
    return execFileSync("git", args, { encoding: "utf8" }).trim()
  } catch (err) {
    if (allowFail) return ""
    throw err
  }
}

function fail(message) {
  console.error(`[release:prepare] ${message}`)
  process.exit(1)
}

const rawArgs = process.argv.slice(2)
const flags = new Set(rawArgs.filter((arg) => arg.startsWith("--")))
const positional = rawArgs.filter((arg) => !arg.startsWith("--"))

const target = positional[0]
if (!target) {
  fail('Missing version target. Usage: node scripts/ops/prepare-release.mjs <patch|minor|major|X.Y.Z> [--dry-run] [--open-pr] [--allow-branch]')
}

const dryRun = flags.has("--dry-run")
const openPr = flags.has("--open-pr")
const allowBranch = flags.has("--allow-branch")

const currentBranch = git(["rev-parse", "--abbrev-ref", "HEAD"])
if (!dryRun && !allowBranch && currentBranch !== "staging") {
  fail(`Release preparation must run from the "staging" branch (currently on "${currentBranch}"). Pass --allow-branch to override.`)
}

const dirty = git(["status", "--porcelain"])
if (!dryRun && dirty) {
  fail(`Working tree has uncommitted changes:\n${dirty}`)
}

const pkgPath = resolve(process.cwd(), "package.json")
const pkgRaw = readFileSync(pkgPath, "utf8")
const pkg = JSON.parse(pkgRaw)

let nextVersion
try {
  nextVersion = bumpSemver(pkg.version, target)
} catch (err) {
  fail(err instanceof Error ? err.message : String(err))
}

git(["fetch", "origin", "--tags", "--force"], { allowFail: true })
const existingTag = git(["tag", "-l", `v${nextVersion}`])
if (existingTag) {
  fail(`Tag "v${nextVersion}" already exists. Choose a newer version.`)
}

console.log(`[release:prepare] ${pkg.version} -> v${nextVersion} (branch: ${currentBranch})`)

if (dryRun) {
  console.log("[release:prepare] --dry-run enabled; no files modified.")
  process.exit(0)
}

if (nextVersion !== pkg.version) {
  const updatedPkg = { ...pkg, version: nextVersion }
  writeFileSync(pkgPath, `${JSON.stringify(updatedPkg, null, 2)}\n`, "utf8")
  console.log(`[release:prepare] Updated package.json to ${nextVersion}`)
} else {
  console.log(`[release:prepare] package.json is already at ${nextVersion}`)
}

const testRun = spawnSync("pnpm", ["test"], { stdio: "inherit" })
if (testRun.status !== 0) {
  fail("Test suite failed. Resolve failures before releasing.")
}

if (openPr) {
  const pkgDirty = git(["status", "--porcelain", "--", "package.json"])
  if (pkgDirty) {
    execFileSync("git", ["add", "package.json"], { stdio: "inherit" })
    execFileSync("git", ["commit", "-m", `chore(release): v${nextVersion}`], {
      stdio: "inherit",
    })
  }
  execFileSync("git", ["push", "origin", `HEAD:${currentBranch}`], { stdio: "inherit" })

  const existingPrUrl = execFileSync(
    "gh",
    [
      "pr",
      "list",
      "--state",
      "open",
      "--base",
      "main",
      "--head",
      currentBranch,
      "--json",
      "url",
      "--jq",
      ".[0].url // \"\"",
    ],
    { encoding: "utf8" },
  ).trim()

  if (existingPrUrl) {
    console.log(`[release:prepare] Existing Release PR updated: ${existingPrUrl}`)
  } else {
    execFileSync(
      "gh",
      [
        "pr",
        "create",
        "--base",
        "main",
        "--head",
        currentBranch,
        "--title",
        `Release v${nextVersion}`,
        "--body",
        `Promotes \`${currentBranch}\` to \`main\` for production deployment as \`v${nextVersion}\`.`,
      ],
      { stdio: "inherit" },
    )
  }
}
