#!/usr/bin/env node

// Reseed the default timeline event types for one or all memorial sites.
// Idempotent: existing rows are left untouched, only missing defaults are
// inserted via UPSERT on (site_id, value).
//
// Usage:
//   node scripts/ops/reseed-timeline-event-types.mjs                # all sites
//   node scripts/ops/reseed-timeline-event-types.mjs --site-slug=peter
//
// Required env (loaded from .env / .env.local automatically):
//   - NEXT_PUBLIC_SUPABASE_URL
//   - SUPABASE_SERVICE_ROLE_KEY

import { existsSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import dotenv from "dotenv"
import { createClient } from "@supabase/supabase-js"

import {
  DEFAULT_TIMELINE_TYPES,
  reseedTimelineEventTypesWithDeps,
} from "../../lib/timeline-event-types/site-scoped-fetch.mjs"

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

function parseArgs(argv) {
  const out = {}
  for (const raw of argv) {
    if (!raw.startsWith("--")) continue
    const eq = raw.indexOf("=")
    if (eq === -1) {
      out[raw.slice(2)] = true
      continue
    }
    out[raw.slice(2, eq)] = raw.slice(eq + 1)
  }
  return out
}

async function main() {
  loadLocalEnvFiles()

  const args = parseArgs(process.argv.slice(2))
  const targetSlug = typeof args["site-slug"] === "string" ? args["site-slug"].trim().toLowerCase() : ""

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in env.")
    process.exit(2)
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  console.log(`[reseed-timeline] Target Supabase: ${supabaseUrl}`)
  console.log(targetSlug ? `[reseed-timeline] Target site slug: ${targetSlug}` : "[reseed-timeline] Target: all sites")

  let sitesQuery = admin.from("sites").select("id, slug, name").order("slug", { ascending: true })
  if (targetSlug) sitesQuery = sitesQuery.eq("slug", targetSlug)
  const { data: sitesData, error: sitesError } = await sitesQuery

  if (sitesError) {
    console.error(`[reseed-timeline] Failed to list sites: ${sitesError.message}`)
    process.exit(3)
  }

  const sites = sitesData ?? []
  if (sites.length === 0) {
    console.log("[reseed-timeline] No sites matched — nothing to do.")
    return
  }

  const results = await reseedTimelineEventTypesWithDeps({
    admin,
    defaults: DEFAULT_TIMELINE_TYPES,
    sites,
  })

  let totalInserted = 0
  let totalSkipped = 0
  let totalErrors = 0
  for (const r of results) {
    if (r.error) {
      totalErrors += 1
      console.error(`  ${r.slug ?? r.siteId}: ERROR — ${r.error}`)
      continue
    }
    totalInserted += r.inserted
    totalSkipped += r.skipped
    console.log(`  ${r.slug ?? r.siteId}: inserted=${r.inserted}, skipped=${r.skipped}`)
  }

  console.log("")
  console.log(`[reseed-timeline] Done. inserted=${totalInserted}, skipped=${totalSkipped}, errors=${totalErrors}`)

  if (totalErrors > 0) process.exit(4)
}

main().catch((err) => {
  console.error("[reseed-timeline] Unexpected error:", err?.stack ?? err)
  process.exit(1)
})
