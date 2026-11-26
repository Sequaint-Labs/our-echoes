#!/usr/bin/env node

/**
 * Create a timestamped, manifest-verified backup of the linked remote Supabase database
 * (roles, schema for public/storage/auth, COPY data dump, and migration status).
 *
 * Usage:
 *   node scripts/ops/backup-supabase.mjs [--workdir <dir>] [--out <dir>]
 */

import { createHash } from "node:crypto"
import { execFileSync } from "node:child_process"
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import process from "node:process"

function fail(message) {
  console.error(`[db:backup] ${message}`)
  process.exit(1)
}

function parseArgs(argv) {
  let workdir = process.cwd()
  let outRoot = null
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === "--workdir" && argv[i + 1]) {
      workdir = resolve(argv[++i])
    } else if (arg === "--out" && argv[i + 1]) {
      outRoot = resolve(argv[++i])
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: node scripts/ops/backup-supabase.mjs [--workdir <dir>] [--out <dir>]",
      )
      process.exit(0)
    }
  }
  return { workdir, outRoot: outRoot ?? join(workdir, "backups", "supabase") }
}

function formatTimestampUtc(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0")
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `-${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  )
}

function runSupabase(args, workdir, { capture = false } = {}) {
  try {
    return execFileSync("supabase", [...args, "--workdir", workdir], {
      encoding: "utf8",
      stdio: capture ? ["ignore", "pipe", "pipe"] : ["ignore", "inherit", "inherit"],
      maxBuffer: 50 * 1024 * 1024,
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    fail(`supabase ${args.join(" ")} failed: ${msg}`)
  }
}

function sha256File(filePath) {
  const hash = createHash("sha256")
  hash.update(readFileSync(filePath))
  return hash.digest("hex")
}

const { workdir, outRoot } = parseArgs(process.argv.slice(2))
const now = new Date()
const stamp = formatTimestampUtc(now)
const backupDir = join(outRoot, stamp)
mkdirSync(backupDir, { recursive: true })

console.log(`[db:backup] Writing Supabase backup to ${backupDir}`)

const rolesPath = join(backupDir, "roles.sql")
const schemaPath = join(backupDir, "schema.sql")
const dataPath = join(backupDir, "data.sql")
const migrationsPath = join(backupDir, "migrations.txt")

runSupabase(["db", "dump", "--linked", "--role-only", "-f", rolesPath], workdir)
runSupabase(
  ["db", "dump", "--linked", "-s", "public,storage,auth", "-f", schemaPath],
  workdir,
)
runSupabase(
  [
    "db",
    "dump",
    "--linked",
    "--data-only",
    "--use-copy",
    "-s",
    "public,storage,auth",
    "-f",
    dataPath,
  ],
  workdir,
)

const migrationOutput = runSupabase(["migration", "list"], workdir, {
  capture: true,
})
writeFileSync(migrationsPath, migrationOutput, "utf8")

const expectedSqlFiles = [
  { name: "roles.sql", path: rolesPath, minBytes: 100 },
  { name: "schema.sql", path: schemaPath, minBytes: 1024 },
  { name: "data.sql", path: dataPath, minBytes: 100 },
  { name: "migrations.txt", path: migrationsPath, minBytes: 50 },
]

const files = expectedSqlFiles.map(({ name, path, minBytes }) => {
  const st = statSync(path)
  if (st.size < minBytes) {
    fail(
      `Backup artifact ${name} is unexpectedly small (${st.size} bytes < ${minBytes} bytes).`,
    )
  }
  return {
    name,
    bytes: st.size,
    sha256: sha256File(path),
  }
})

let gitSha = "unknown"
let gitBranch = "unknown"
try {
  gitSha = execFileSync("git", ["-C", workdir, "rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim()
  gitBranch = execFileSync(
    "git",
    ["-C", workdir, "rev-parse", "--abbrev-ref", "HEAD"],
    { encoding: "utf8" },
  ).trim()
} catch {
  // Ignore git metadata errors outside a git checkout
}

const manifest = {
  createdAtUtc: now.toISOString(),
  backupDir,
  workdir,
  gitBranch,
  gitSha,
  schemas: ["public", "storage", "auth"],
  files,
}

const manifestPath = join(backupDir, "manifest.json")
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8")
console.log(`[db:backup] Verified backup complete: ${manifestPath}`)
for (const f of files) {
  console.log(`  - ${f.name}: ${f.bytes} bytes (sha256:${f.sha256.slice(0, 12)})`)
}
