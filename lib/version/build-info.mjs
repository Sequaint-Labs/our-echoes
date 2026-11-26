/**
 * Pure-ESM release & build-version utilities shared across Next config,
 * Platform Admin UI, release preparation scripts, and unit tests.
 */

const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)$/

/**
 * Parse a strict X.Y.Z SemVer string into numeric parts.
 * @param {string | null | undefined} version
 * @returns {{ major: number; minor: number; patch: number; raw: string } | null}
 */
export function parseSemver(version) {
  if (typeof version !== "string") return null
  const trimmed = version.trim()
  const match = SEMVER_RE.exec(trimmed)
  if (!match) return null
  const major = Number.parseInt(match[1], 10)
  const minor = Number.parseInt(match[2], 10)
  const patch = Number.parseInt(match[3], 10)
  return { major, minor, patch, raw: `${major}.${minor}.${patch}` }
}

/**
 * Compute the next SemVer version from `currentVersion` given `"patch"`,
 * `"minor"`, `"major"`, or an explicit `"X.Y.Z"` target string.
 * @param {string} currentVersion
 * @param {string} target
 * @returns {string}
 */
export function bumpSemver(currentVersion, target) {
  const current = parseSemver(currentVersion)
  if (!current) {
    throw new Error(`Invalid current SemVer version: "${String(currentVersion)}"`)
  }
  if (typeof target !== "string" || !target.trim()) {
    throw new Error('Release target must be "patch", "minor", "major", or "X.Y.Z".')
  }

  const normalized = target.trim().toLowerCase()
  if (normalized === "patch") {
    return `${current.major}.${current.minor}.${current.patch + 1}`
  }
  if (normalized === "minor") {
    return `${current.major}.${current.minor + 1}.0`
  }
  if (normalized === "major") {
    return `${current.major + 1}.0.0`
  }

  const explicit = parseSemver(target)
  if (!explicit) {
    throw new Error(
      `Invalid release target "${target}". Expected "patch", "minor", "major", or "X.Y.Z".`,
    )
  }
  return explicit.raw
}

/**
 * Format a git SHA into a lowercase 7-character short hash, or `"local"`.
 * @param {string | null | undefined} sha
 * @returns {string}
 */
export function formatShortSha(sha) {
  if (typeof sha !== "string") return "local"
  const trimmed = sha.trim()
  const match = /^[0-9a-f]{7,40}/i.exec(trimmed)
  if (!match) return "local"
  return match[0].slice(0, 7).toLowerCase()
}

/**
 * Normalize a deployment environment string to `"production"`, `"preview"`, or `"dev"`.
 * @param {string | null | undefined} env
 * @returns {"production" | "preview" | "dev"}
 */
export function normalizeDeployEnv(env) {
  if (typeof env !== "string") return "dev"
  const normalized = env.trim().toLowerCase()
  if (normalized === "production") return "production"
  if (normalized === "preview") return "preview"
  return "dev"
}

/**
 * Build the structured release badge shown inside Platform Admin.
 * @param {{
 *   version?: string | null
 *   commitSha?: string | null
 *   deployEnv?: string | null
 * }} input
 * @returns {{
 *   versionLabel: string
 *   shortSha: string
 *   envLabel: "production" | "preview" | "dev"
 *   summary: string
 * }}
 */
export function formatBuildBadge({ version, commitSha, deployEnv } = {}) {
  const parsed = parseSemver(version)
  const versionLabel = parsed ? `v${parsed.raw}` : "v0.0.0"
  const shortSha = formatShortSha(commitSha)
  const envLabel = normalizeDeployEnv(deployEnv)
  return {
    versionLabel,
    shortSha,
    envLabel,
    summary: `${versionLabel} · ${shortSha}`,
  }
}
