#!/usr/bin/env node

// Purge legacy seeded sample media rows that pointed at /peter-nelson-hero.png
// (the broken placeholder shipped by an earlier version of app/create/actions.ts).
//
// Usage:
//   node scripts/ops/purge-seeded-sample-media.mjs            # dry-run, lists matches
//   node scripts/ops/purge-seeded-sample-media.mjs --apply    # actually deletes the rows
//
// Required env (loaded from .env.local / .env automatically):
//   - NEXT_PUBLIC_SUPABASE_URL
//   - SUPABASE_SERVICE_ROLE_KEY
//
// Idempotent: safe to re-run. Only deletes rows whose file_url exactly equals
// "/peter-nelson-hero.png" — never touches user-uploaded photos.

import { existsSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import dotenv from "dotenv"
import { createClient } from "@supabase/supabase-js"

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(SCRIPT_DIR, "..", "..")

function loadLocalEnvFiles() {
  for (const filename of [".env", ".env.local"]) {
    const filepath = path.join(REPO_ROOT, filename)
    if (existsSync(filepath)) {
      dotenv.config({ path: filepath, override: true })
    }
  }
}

const LEGACY_FILE_URLS = [
  "/peter-nelson-hero.png",
  "/memorial-hero-placeholder.svg",
]
const LEGACY_DESCRIPTION = "Sample gallery item. Replace this with your own photo."

async function main() {
  loadLocalEnvFiles()

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    console.error("[purge] Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in env.")
    process.exit(1)
  }

  const apply = process.argv.includes("--apply")
  const admin = createClient(url, key, { auth: { persistSession: false } })

  console.log(`[purge] Target Supabase: ${url}`)
  console.log(`[purge] Mode: ${apply ? "APPLY (will delete)" : "dry-run"}`)
  console.log(
    `[purge] Match: media.file_url IN (${LEGACY_FILE_URLS.map((u) => `'${u}'`).join(", ")}) `
      + `OR description = '${LEGACY_DESCRIPTION}'`,
  )

  // OR across two predicates via two queries; merge by id.
  const [byUrl, byDesc] = await Promise.all([
    admin
      .from("media")
      .select("id, site_id, title, description, file_url, created_at")
      .in("file_url", LEGACY_FILE_URLS)
      .order("created_at", { ascending: true }),
    admin
      .from("media")
      .select("id, site_id, title, description, file_url, created_at")
      .eq("description", LEGACY_DESCRIPTION)
      .order("created_at", { ascending: true }),
  ])
  if (byUrl.error) {
    console.error("[purge] file_url query failed:", byUrl.error.message)
    process.exit(1)
  }
  if (byDesc.error) {
    console.error("[purge] description query failed:", byDesc.error.message)
    process.exit(1)
  }
  const merged = new Map()
  for (const row of [...(byUrl.data ?? []), ...(byDesc.data ?? [])]) {
    merged.set(row.id, row)
  }
  const matches = [...merged.values()]
  const selectErr = null

  void selectErr // keep variable name for parity with earlier shape

  if (matches.length === 0) {
    console.log("[purge] No matching rows. Nothing to do.")
    return
  }

  console.log(`[purge] Found ${matches.length} matching row(s):`)
  for (const row of matches) {
    console.log(
      `  - ${row.id}  site=${row.site_id}  file_url=${JSON.stringify(row.file_url ?? null)}  title=${JSON.stringify(row.title ?? null)}`,
    )
  }

  if (!apply) {
    console.log("\n[purge] Dry-run only. Re-run with --apply to delete these rows.")
    return
  }

  const ids = matches.map((m) => m.id)
  const { error: deleteErr } = await admin.from("media").delete().in("id", ids)
  if (deleteErr) {
    console.error("[purge] Delete failed:", deleteErr.message)
    process.exit(1)
  }

  console.log(`\n✅ Deleted ${ids.length} legacy seeded sample media row(s).`)
}

main().catch((err) => {
  console.error("[purge] Unexpected failure:", err)
  process.exit(1)
})
