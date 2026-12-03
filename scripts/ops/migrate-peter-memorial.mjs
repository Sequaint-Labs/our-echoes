#!/usr/bin/env node
/**
 * Idempotent cross-Supabase migration for `peter.tudhopenelson.com` -> `OurEchoes.org`.
 *
 * Defaults to --dry-run (strictly read-only against both source and target).
 * Pass --apply to execute writes against target Supabase (source stays read-only).
 * Pass --stage-domain to also stage the custom domain in `public.site_domains`
 * with status = 'pending_dns' (so live production DNS is never altered prematurely).
 */

import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { createClient } from "@supabase/supabase-js"
import {
  PETER_LEGACY_BLOB_ABOUT_URL,
  PETER_PRIMARY_DOMAIN,
  PETER_PUBLIC_BUCKET,
  PETER_SITE_NAME,
  PETER_SITE_SLUG,
  buildPeterMembershipRow,
  buildPeterSiteSettingsRows,
  buildPeterTargetStoragePath,
  buildTargetProfileRow,
  buildUserIdRemap,
  extractSourceStoragePath,
  remapRowForTargetSite,
  resolveTargetMediaBucket,
} from "../../lib/migration/peter-migration-core.mjs"
import { DEFAULT_TIMELINE_TYPES } from "../../lib/timeline-event-types/site-scoped-fetch.mjs"

const args = new Set(process.argv.slice(2))
const APPLY = args.has("--apply")
const STAGE_DOMAIN = args.has("--stage-domain")

const SOURCE_URL = (process.env.SOURCE_SUPABASE_URL || "").trim()
const SOURCE_KEY = (process.env.SOURCE_SUPABASE_SERVICE_ROLE_KEY || "").trim()
const SOURCE_POSTGRES_URL = (process.env.SOURCE_POSTGRES_URL || "").trim()
const TARGET_URL = (
  process.env.TARGET_SUPABASE_URL
  || process.env.NEXT_PUBLIC_SUPABASE_URL
  || ""
).trim()
const TARGET_KEY = (
  process.env.TARGET_SUPABASE_SERVICE_ROLE_KEY
  || process.env.SUPABASE_SERVICE_ROLE_KEY
  || ""
).trim()
const TARGET_POSTGRES_URL = (process.env.TARGET_POSTGRES_URL || "").trim()
const OWNER_EMAIL = (process.env.PETER_OWNER_EMAIL || "").trim().toLowerCase()

function resolveHeroImagePath() {
  const candidates = [
    process.env.PETER_HERO_IMAGE_PATH,
    process.env.PETER_SOURCE_REPO_DIR
      ? resolve(process.env.PETER_SOURCE_REPO_DIR, "public/peter-nelson-hero.png")
      : null,
    resolve("../peter-nelson-memorial/public/peter-nelson-hero.png"),
  ].filter(Boolean)

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate
    }
  }
  throw new Error(
    `Could not locate peter-nelson-hero.png. Checked: ${candidates.join(", ")}. Set PETER_HERO_IMAGE_PATH or PETER_SOURCE_REPO_DIR.`,
  )
}

function findPsqlBinary() {
  for (const candidate of [
    process.env.PSQL_BIN,
    "/opt/homebrew/opt/libpq/bin/psql",
    "/opt/homebrew/bin/psql",
    "psql",
  ].filter(Boolean)) {
    if (candidate === "psql" || existsSync(candidate)) {
      return candidate
    }
  }
  return null
}

function requireCreds() {
  if (!SOURCE_URL || !SOURCE_KEY || !TARGET_URL || !TARGET_KEY) {
    console.error(
      "Missing required env vars: SOURCE_SUPABASE_URL, SOURCE_SUPABASE_SERVICE_ROLE_KEY, TARGET_SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL), and TARGET_SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SERVICE_ROLE_KEY).",
    )
    process.exit(1)
  }
}

async function listAllAuthUsers(client) {
  const users = []
  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw new Error(`listUsers failed on page ${page}: ${error.message}`)
    const batch = data?.users ?? []
    users.push(...batch)
    if (batch.length < 200) break
  }
  return users
}

function readSourceAuthHashesFromPostgres(postgresUrl) {
  if (!postgresUrl) return new Map()
  const psql = findPsqlBinary()
  if (!psql) {
    console.warn("[migrate-peter] SOURCE_POSTGRES_URL provided, but `psql` binary was not found; password hashes cannot be read.")
    return new Map()
  }
  // Strictly read-only SELECT against source auth.users to preserve bcrypt hashes.
  const out = execFileSync(
    psql,
    [
      postgresUrl,
      "-X",
      "-t",
      "-A",
      "-c",
      "SELECT coalesce(json_agg(row_to_json(u)), '[]'::json) FROM (SELECT id, email, encrypted_password, email_confirmed_at, raw_user_meta_data, created_at FROM auth.users ORDER BY created_at) u;",
    ],
    { encoding: "utf8" },
  ).trim()
  const rows = JSON.parse(out || "[]")
  return new Map(rows.map((r) => [String(r.id), r]))
}

async function createTargetAuthUserWithHash({ targetUrl, targetKey, user, pgUser }) {
  const passwordHash = pgUser?.encrypted_password ?? user.encrypted_password ?? null
  const payload = {
    id: user.id,
    email: user.email,
    email_confirm: Boolean(pgUser?.email_confirmed_at ?? user.email_confirmed_at ?? true),
    user_metadata: pgUser?.raw_user_meta_data ?? user.user_metadata ?? {},
  }
  if (typeof passwordHash === "string" && passwordHash.length > 0) {
    payload.password_hash = passwordHash
  }

  const res = await fetch(`${targetUrl}/auth/v1/admin/users`, {
    method: "POST",
    headers: {
      apikey: targetKey,
      Authorization: `Bearer ${targetKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  })
  const text = await res.text()
  let parsed = null
  try {
    parsed = JSON.parse(text)
  } catch {
    parsed = null
  }
  if (!res.ok) {
    const msg = parsed?.msg || parsed?.message || parsed?.error_description || text
    if (!/already/i.test(String(msg))) {
      throw new Error(`createUser failed for ${user.id} (${res.status}): ${msg}`)
    }
    return { createdId: user.id, usedPasswordHash: Boolean(payload.password_hash) }
  }
  return {
    createdId: String(parsed?.id ?? user.id),
    usedPasswordHash: Boolean(payload.password_hash),
  }
}

async function fetchAllRows(client, table, orderCol = "created_at") {
  const { data, error } = await client.from(table).select("*").order(orderCol, { ascending: true })
  if (error) throw new Error(`Failed to fetch ${table}: ${error.message}`)
  return data ?? []
}

async function uploadBufferToTarget(targetClient, bucket, objectPath, buffer, contentType) {
  if (!APPLY) {
    return `${TARGET_URL}/storage/v1/object/public/${bucket}/${objectPath}`
  }
  const { error } = await targetClient.storage.from(bucket).upload(objectPath, buffer, {
    contentType,
    upsert: true,
  })
  if (error) throw new Error(`Storage upload failed for ${bucket}/${objectPath}: ${error.message}`)
  const {
    data: { publicUrl },
  } = targetClient.storage.from(bucket).getPublicUrl(objectPath)
  return publicUrl
}

async function main() {
  requireCreds()
  console.log(
    `[migrate-peter] Mode: ${APPLY ? "APPLY (writes enabled)" : "DRY-RUN (no writes)"} | Source: ${SOURCE_URL} -> Target: ${TARGET_URL}`,
  )

  const source = createClient(SOURCE_URL, SOURCE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const target = createClient(TARGET_URL, TARGET_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  // 1. Read all source records + target auth users/existing site strictly before writes.
  const [
    sourceUsers,
    targetUsers,
    sourceProfiles,
    sourceMedia,
    sourceMessages,
    sourceComments,
    sourceHearts,
    sourceEventTypes,
    sourceEvents,
    sourceSettings,
    existingSiteRes,
  ] = await Promise.all([
    listAllAuthUsers(source),
    listAllAuthUsers(target),
    fetchAllRows(source, "profiles"),
    fetchAllRows(source, "media"),
    fetchAllRows(source, "messages"),
    fetchAllRows(source, "comments"),
    fetchAllRows(source, "hearts"),
    fetchAllRows(source, "timeline_event_types", "display_order").catch(() => []),
    fetchAllRows(source, "timeline_events", "display_order"),
    fetchAllRows(source, "site_settings", "key").catch(() => []),
    target
      .from("sites")
      .select("id, slug, published_at, created_by, theme, access_mode")
      .eq("slug", PETER_SITE_SLUG)
      .maybeSingle(),
  ])

  const sourcePgUsers = readSourceAuthHashesFromPostgres(SOURCE_POSTGRES_URL)
  const { userIdMap, missingUsers } = buildUserIdRemap(sourceUsers, targetUsers)

  // Identify Primary Steward (`created_by`) from overlapping admin profiles or admin profiles.
  const adminProfiles = sourceProfiles.filter((p) => p.is_admin === true)
  const stewardSourceProfile =
    (OWNER_EMAIL
      ? adminProfiles.find((p) => String(p.email ?? "").trim().toLowerCase() === OWNER_EMAIL)
      : null)
    ?? adminProfiles.find((p) => String(p.full_name ?? "").toLowerCase().includes("bryan"))
    ?? adminProfiles[0]
    ?? null
  const primaryStewardTargetUserId = stewardSourceProfile
    ? (userIdMap.get(String(stewardSourceProfile.id)) ?? String(stewardSourceProfile.id))
    : null

  // 2. Create/verify missing auth users (preserving bcrypt password_hash when available).
  let usersWithPasswordHash = 0
  for (const u of missingUsers) {
    const pgUser = sourcePgUsers.get(String(u.id))
    if (pgUser?.encrypted_password) {
      usersWithPasswordHash += 1
    }
    if (APPLY) {
      const { createdId } = await createTargetAuthUserWithHash({
        targetUrl: TARGET_URL,
        targetKey: TARGET_KEY,
        user: u,
        pgUser,
      })
      if (createdId && createdId !== String(u.id)) {
        userIdMap.set(String(u.id), createdId)
      }
    }
  }

  // Optional sanity check against TARGET_POSTGRES_URL when provided to verify GoTrue stored password_hash.
  if (APPLY && TARGET_POSTGRES_URL && missingUsers.length > 0 && usersWithPasswordHash > 0) {
    const psql = findPsqlBinary()
    if (psql) {
      const idsSql = missingUsers.map((u) => `'${String(userIdMap.get(String(u.id)) ?? u.id)}'`).join(",")
      const storedCount = Number(
        execFileSync(
          psql,
          [
            TARGET_POSTGRES_URL,
            "-X",
            "-t",
            "-A",
            "-c",
            `SELECT count(*)::int FROM auth.users WHERE id IN (${idsSql}) AND encrypted_password LIKE '$2%';`,
          ],
          { encoding: "utf8" },
        ).trim(),
      )
      if (storedCount < usersWithPasswordHash) {
        throw new Error(
          `GoTrue Admin API stored encrypted_password for only ${storedCount}/${usersWithPasswordHash} migrated users. Aborting to prevent broken logins.`,
        )
      }
    }
  }

  // 3. Ensure target site row (`slug = 'peter'`, `theme = null`, `access_mode = 'public'`).
  const existingSite = existingSiteRes?.data ?? null
  let targetSiteId = existingSite?.id ?? null
  if (!targetSiteId && APPLY) {
    const now = new Date().toISOString()
    const { data: insertedSite, error: siteErr } = await target
      .from("sites")
      .insert({
        slug: PETER_SITE_SLUG,
        name: PETER_SITE_NAME,
        is_active: true,
        published_at: now,
        created_by: primaryStewardTargetUserId,
        theme: null,
        access_mode: "public",
      })
      .select("id")
      .single()
    if (siteErr) throw new Error(`Failed to create target site: ${siteErr.message}`)
    targetSiteId = insertedSite.id
  } else if (targetSiteId && APPLY) {
    // Ensure Primary Steward and published visibility are intact without changing an explicit custom theme if already customized later.
    const updates = {}
    if (!existingSite.created_by && primaryStewardTargetUserId) {
      updates.created_by = primaryStewardTargetUserId
    }
    if (!existingSite.published_at) {
      updates.published_at = new Date().toISOString()
    }
    if (Object.keys(updates).length > 0) {
      const { error: updErr } = await target.from("sites").update(updates).eq("id", targetSiteId)
      if (updErr) throw new Error(`Failed to update target site: ${updErr.message}`)
    }
  } else if (!targetSiteId) {
    targetSiteId = "00000000-0000-0000-0000-000000000000"
  }

  // 4. Profiles & site_memberships.
  const membershipRows = sourceProfiles.map((p) =>
    buildPeterMembershipRow(p, {
      siteId: targetSiteId,
      mappedUserId: userIdMap.get(String(p.id)) ?? String(p.id),
    }),
  )

  if (APPLY) {
    const mappedProfileIds = sourceProfiles.map((p) => userIdMap.get(String(p.id)) ?? String(p.id))
    const { data: existingTargetProfiles, error: existingProfErr } = await target
      .from("profiles")
      .select("id, full_name, first_name, last_name, avatar_url")
      .in("id", mappedProfileIds)
    if (existingProfErr) throw new Error(`Failed reading target profiles: ${existingProfErr.message}`)
    const existingProfileById = new Map((existingTargetProfiles ?? []).map((p) => [String(p.id), p]))

    const profilesToInsert = []
    for (const p of sourceProfiles) {
      const mappedId = userIdMap.get(String(p.id)) ?? String(p.id)
      const built = buildTargetProfileRow(p, mappedId)
      const existing = existingProfileById.get(mappedId)
      if (!existing) {
        profilesToInsert.push(built)
      } else {
        // Only fill missing name/avatar fields on pre-existing target profiles; never overwrite platform flags.
        const patch = {}
        if (!existing.full_name && built.full_name) patch.full_name = built.full_name
        if (!existing.first_name && built.first_name) patch.first_name = built.first_name
        if (!existing.last_name && built.last_name) patch.last_name = built.last_name
        if (!existing.avatar_url && built.avatar_url) patch.avatar_url = built.avatar_url
        if (Object.keys(patch).length > 0) {
          const { error: patchErr } = await target.from("profiles").update(patch).eq("id", mappedId)
          if (patchErr) throw new Error(`Profile backfill failed for ${mappedId}: ${patchErr.message}`)
        }
      }
    }

    if (profilesToInsert.length > 0) {
      const { error: profErr } = await target
        .from("profiles")
        .upsert(profilesToInsert, { onConflict: "id" })
      if (profErr) throw new Error(`profiles upsert failed: ${profErr.message}`)
    }

    if (membershipRows.length > 0) {
      const { error: memErr } = await target
        .from("site_memberships")
        .upsert(membershipRows, { onConflict: "site_id,user_id" })
      if (memErr) throw new Error(`site_memberships upsert failed: ${memErr.message}`)
    }
  }

  // 5. Upload canonical hero portrait + About portrait to `memorial-media`.
  const localHeroPath = resolveHeroImagePath()
  const heroBuffer = readFileSync(localHeroPath)
  const targetHeroUrl = await uploadBufferToTarget(
    target,
    PETER_PUBLIC_BUCKET,
    "peter/hero-portrait.png",
    heroBuffer,
    "image/png",
  )

  let targetAboutUrl = targetHeroUrl
  const aboutResp = await fetch(PETER_LEGACY_BLOB_ABOUT_URL)
  if (aboutResp.ok) {
    const aboutBuffer = Buffer.from(await aboutResp.arrayBuffer())
    targetAboutUrl = await uploadBufferToTarget(
      target,
      PETER_PUBLIC_BUCKET,
      "peter/about-portrait.png",
      aboutBuffer,
      aboutResp.headers.get("content-type") || "image/png",
    )
  } else {
    console.warn(`[migrate-peter] Could not fetch legacy blob About portrait (${aboutResp.status}); falling back to hero portrait.`)
  }

  // 6. Copy media storage objects + thumbnails, routing `family_only` items to private `memorial-family-media`.
  const urlMap = new Map()
  let copiedPublicObjects = 0
  let copiedFamilyObjects = 0
  for (const row of sourceMedia) {
    const destBucket = resolveTargetMediaBucket(row.visibility)
    for (const candidateUrl of [row.file_url, row.thumbnail_url]) {
      if (!candidateUrl || urlMap.has(candidateUrl)) continue
      const sourcePath = extractSourceStoragePath(candidateUrl, PETER_PUBLIC_BUCKET)
      if (!sourcePath) continue
      const targetPath = buildPeterTargetStoragePath(sourcePath)
      let newUrl = `${TARGET_URL}/storage/v1/object/public/${destBucket}/${targetPath}`
      if (APPLY) {
        const { data: blob, error: dlErr } = await source.storage
          .from(PETER_PUBLIC_BUCKET)
          .download(sourcePath)
        if (dlErr || !blob) {
          throw new Error(`Failed downloading source media ${sourcePath}: ${dlErr?.message ?? "empty"}`)
        }
        const buf = Buffer.from(await blob.arrayBuffer())
        newUrl = await uploadBufferToTarget(
          target,
          destBucket,
          targetPath,
          buf,
          blob.type || "application/octet-stream",
        )
      }
      urlMap.set(candidateUrl, newUrl)
      if (destBucket === PETER_PUBLIC_BUCKET) copiedPublicObjects += 1
      else copiedFamilyObjects += 1
    }
  }

  // 7. Remap content tables.
  const remappedMedia = sourceMedia.map((row) =>
    remapRowForTargetSite(row, { siteId: targetSiteId, userIdMap, urlMap }),
  )
  const remappedMessages = sourceMessages.map((row) =>
    remapRowForTargetSite(row, { siteId: targetSiteId, userIdMap, urlMap }),
  )
  const remappedComments = sourceComments.map((row) =>
    remapRowForTargetSite(row, { siteId: targetSiteId, userIdMap, urlMap }),
  )
  const remappedHearts = sourceHearts.map((row) =>
    remapRowForTargetSite(row, { siteId: targetSiteId, userIdMap, urlMap }),
  )
  const mergedEventTypesMap = new Map()
  for (const t of DEFAULT_TIMELINE_TYPES) {
    mergedEventTypesMap.set(t.value, { site_id: targetSiteId, ...t })
  }
  for (const t of sourceEventTypes) {
    if (!t?.value) continue
    mergedEventTypesMap.set(t.value, {
      site_id: targetSiteId,
      value: t.value,
      label: t.label,
      bg_color: t.bg_color ?? t.color ?? "bg-slate-200",
      text_color: t.text_color ?? "text-slate-900",
      border_color: t.border_color ?? "border-slate-300/80",
      display_order: t.display_order ?? mergedEventTypesMap.size + 1,
    })
  }
  const remappedEventTypes = Array.from(mergedEventTypesMap.values())
  const remappedEvents = sourceEvents.map((row) =>
    remapRowForTargetSite(row, { siteId: targetSiteId, userIdMap, urlMap }),
  )

  const flipMin = sourceSettings.find((s) => s.key === "memory_flip_min_seconds")?.value ?? "2"
  const flipMax = sourceSettings.find((s) => s.key === "memory_flip_max_seconds")?.value ?? "5"
  const settingsRows = buildPeterSiteSettingsRows({
    siteId: targetSiteId,
    heroImageUrl: targetHeroUrl,
    aboutImageUrl: targetAboutUrl,
    flipMinSeconds: flipMin,
    flipMaxSeconds: flipMax,
  })

  if (APPLY) {
    if (remappedMedia.length > 0) {
      const { error } = await target.from("media").upsert(remappedMedia, { onConflict: "id" })
      if (error) throw new Error(`media upsert failed: ${error.message}`)
    }
    if (remappedMessages.length > 0) {
      const { error } = await target.from("messages").upsert(remappedMessages, { onConflict: "id" })
      if (error) throw new Error(`messages upsert failed: ${error.message}`)
    }
    if (remappedComments.length > 0) {
      const { error } = await target.from("comments").upsert(remappedComments, { onConflict: "id" })
      if (error) throw new Error(`comments upsert failed: ${error.message}`)
    }
    if (remappedHearts.length > 0) {
      const { error } = await target.from("hearts").upsert(remappedHearts, { onConflict: "id" })
      if (error) throw new Error(`hearts upsert failed: ${error.message}`)
    }
    if (remappedEventTypes.length > 0) {
      const { error } = await target
        .from("timeline_event_types")
        .upsert(remappedEventTypes, { onConflict: "site_id,value" })
      if (error) throw new Error(`timeline_event_types upsert failed: ${error.message}`)
    }
    if (remappedEvents.length > 0) {
      const { error } = await target
        .from("timeline_events")
        .upsert(remappedEvents, { onConflict: "id" })
      if (error) throw new Error(`timeline_events upsert failed: ${error.message}`)
    }
    const { error: settingsErr } = await target
      .from("site_settings")
      .upsert(settingsRows, { onConflict: "site_id,key" })
    if (settingsErr) throw new Error(`site_settings upsert failed: ${settingsErr.message}`)

    if (STAGE_DOMAIN) {
      const { error: domErr } = await target.from("site_domains").upsert(
        {
          site_id: targetSiteId,
          hostname: PETER_PRIMARY_DOMAIN,
          is_primary: true,
          status: "pending_dns",
          verification_token: "staged-by-peter-migration",
        },
        { onConflict: "hostname" },
      )
      if (domErr) throw new Error(`site_domains stage failed: ${domErr.message}`)
    }
  }

  const memorialAdminsCount = membershipRows.filter((m) => m.role === "memorial_admin").length
  const familyMembersCount = membershipRows.filter((m) => m.is_family).length

  console.table([
    { entity: "auth_users_missing", source: sourceUsers.length, plannedOrApplied: missingUsers.length },
    { entity: "auth_users_with_password_hash", source: sourcePgUsers.size, plannedOrApplied: usersWithPasswordHash },
    { entity: "profiles", source: sourceProfiles.length, plannedOrApplied: sourceProfiles.length },
    { entity: "site_memberships (admins/family)", source: `${adminProfiles.length}/${sourceProfiles.filter((p) => p.is_family).length}`, plannedOrApplied: `${memorialAdminsCount}/${familyMembersCount}` },
    { entity: "storage_objects_public", source: copiedPublicObjects, plannedOrApplied: copiedPublicObjects },
    { entity: "storage_objects_family_only", source: copiedFamilyObjects, plannedOrApplied: copiedFamilyObjects },
    { entity: "media", source: sourceMedia.length, plannedOrApplied: remappedMedia.length },
    { entity: "messages", source: sourceMessages.length, plannedOrApplied: remappedMessages.length },
    { entity: "comments", source: sourceComments.length, plannedOrApplied: remappedComments.length },
    { entity: "hearts", source: sourceHearts.length, plannedOrApplied: remappedHearts.length },
    { entity: "timeline_event_types", source: sourceEventTypes.length, plannedOrApplied: remappedEventTypes.length },
    { entity: "timeline_events", source: sourceEvents.length, plannedOrApplied: remappedEvents.length },
    { entity: "site_settings", source: sourceSettings.length, plannedOrApplied: settingsRows.length },
  ])
  console.log(`[migrate-peter] Done (${APPLY ? "APPLIED" : "DRY-RUN"}). Target site id: ${targetSiteId}`)
}

main().catch((err) => {
  console.error("[migrate-peter] Fatal error:", err)
  process.exit(1)
})
