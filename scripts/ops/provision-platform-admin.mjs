#!/usr/bin/env node

// Provision (or repair) a Platform Admin account on the configured Supabase
// project. Idempotent: existing users are updated, missing rows are inserted.
//
// Usage:
//   node scripts/ops/provision-platform-admin.mjs --email=name@example.com --password=secret123
//   PROVISION_EMAIL=name@example.com PROVISION_PASSWORD=secret123 \
//     node scripts/ops/provision-platform-admin.mjs
//
// Required env (loaded from .env.local / .env automatically):
//   - NEXT_PUBLIC_SUPABASE_URL
//   - SUPABASE_SERVICE_ROLE_KEY
//
// On any failure (missing env, network error, unknown schema), this script
// exits non-zero and prints the dashboard fallback path documented in
// docs/ops/memorial-admin-handoff.md.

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

function parseArgs(argv) {
  const out = {}
  for (const raw of argv) {
    if (!raw.startsWith("--")) continue
    const eq = raw.indexOf("=")
    if (eq === -1) continue
    out[raw.slice(2, eq)] = raw.slice(eq + 1)
  }
  return out
}

function printFallbackInstructions(email) {
  console.error("")
  console.error("─────────────────────────────────────────────────────────────")
  console.error("  Provisioning failed. Manual fallback (Supabase Dashboard):")
  console.error("─────────────────────────────────────────────────────────────")
  console.error("  1. Open Authentication → Users → Add user.")
  console.error(`     Email: ${email}`)
  console.error("     Password: <the password you intended to provision>")
  console.error("     Auto Confirm User: yes")
  console.error("")
  console.error("  2. Open SQL Editor and run, replacing :user_id with the new uuid:")
  console.error("")
  console.error("     INSERT INTO public.profiles (id, email)")
  console.error(`     VALUES ('<user-uuid>', '${email}')`)
  console.error("     ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email;")
  console.error("")
  console.error("     INSERT INTO public.platform_memberships (user_id, role, granted_by)")
  console.error("     VALUES ('<user-uuid>', 'platform_admin', '<user-uuid>')")
  console.error("     ON CONFLICT (user_id, role) DO NOTHING;")
  console.error("─────────────────────────────────────────────────────────────")
}

async function main() {
  loadLocalEnvFiles()

  const args = parseArgs(process.argv.slice(2))
  const email = (args.email ?? process.env.PROVISION_EMAIL ?? "").trim().toLowerCase()
  const password = args.password ?? process.env.PROVISION_PASSWORD ?? ""
  const role = args.role ?? "platform_admin"

  if (!email || !password) {
    console.error(
      "Missing --email and/or --password (or PROVISION_EMAIL / PROVISION_PASSWORD env).",
    )
    printFallbackInstructions(email || "<email>")
    process.exit(2)
  }

  if (role !== "platform_admin" && role !== "platform_owner") {
    console.error(`Invalid --role=${role}. Must be platform_admin or platform_owner.`)
    process.exit(2)
  }

  if (password.length < 8 || password.length > 72) {
    console.error("Password must be between 8 and 72 characters.")
    process.exit(2)
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceRoleKey) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in env.")
    printFallbackInstructions(email)
    process.exit(3)
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  console.log(`[provision] Target Supabase: ${supabaseUrl}`)
  console.log(`[provision] Email: ${email}`)
  console.log(`[provision] Role: ${role}`)

  // 1. Find or create the auth user.
  let userId = null
  try {
    let page = 1
    const perPage = 200
    // Linear scan; small platforms have <1000 users. Increase if needed.
    while (page <= 10 && !userId) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage })
      if (error) throw error
      for (const u of data?.users ?? []) {
        if ((u.email ?? "").toLowerCase() === email) {
          userId = u.id
          break
        }
      }
      if ((data?.users?.length ?? 0) < perPage) break
      page += 1
    }
  } catch (err) {
    console.error("[provision] Failed to list auth users:", err.message ?? err)
    printFallbackInstructions(email)
    process.exit(4)
  }

  if (!userId) {
    console.log("[provision] User not found, creating...")
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    })
    if (error || !data?.user?.id) {
      console.error("[provision] createUser failed:", error?.message ?? "no user returned")
      printFallbackInstructions(email)
      process.exit(5)
    }
    userId = data.user.id
    console.log(`[provision] Created auth user ${userId}`)
  } else {
    console.log(`[provision] Found existing auth user ${userId}, updating password...`)
    const { error } = await admin.auth.admin.updateUserById(userId, {
      password,
      email_confirm: true,
    })
    if (error) {
      console.error("[provision] updateUserById failed:", error.message)
      printFallbackInstructions(email)
      process.exit(6)
    }
    console.log("[provision] Password updated.")
  }

  // 2. Ensure the profile row exists (the auth.users -> profiles link is
  //    typically maintained by a trigger, but we upsert defensively).
  {
    const { error } = await admin
      .from("profiles")
      .upsert({ id: userId, email }, { onConflict: "id" })
    if (error) {
      console.warn(
        `[provision] profiles upsert warning: ${error.message} (continuing — trigger may own this row)`,
      )
    } else {
      console.log("[provision] profiles row ensured.")
    }
  }

  // 3. Ensure the platform membership exists.
  {
    const { error } = await admin
      .from("platform_memberships")
      .upsert(
        { user_id: userId, role, granted_by: userId },
        { onConflict: "user_id,role" },
      )
    if (error) {
      console.error("[provision] platform_memberships upsert failed:", error.message)
      printFallbackInstructions(email)
      process.exit(7)
    }
    console.log(`[provision] platform_memberships(${role}) ensured.`)
  }

  console.log("")
  console.log(`✅ ${email} can now sign in with the supplied password and has ${role} privileges.`)
}

main().catch((err) => {
  console.error("[provision] Unexpected error:", err?.stack ?? err)
  process.exit(1)
})
