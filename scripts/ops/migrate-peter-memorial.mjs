#!/usr/bin/env node
/**
 * Idempotent cross-Supabase migration for `peter.tudhopenelson.com` -> `OurEchoes.org`.
 *
 * Source Supabase: ezubarddysizekmvlrzz.supabase.co
 * Target Supabase: iyxztfezlmxluntvkotn.supabase.co
 *
 * Defaults to --dry-run. Pass --apply to execute writes.
 * Pass --stage-domain to also stage `peter.tudhopenelson.com` in `public.site_domains`.
 */

import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { createClient } from "@supabase/supabase-js"
import {
  PETER_LEGACY_BLOB_ABOUT_URL,
  PETER_PRIMARY_DOMAIN,
  PETER_SITE_NAME,
  PETER_SITE_SLUG,
  buildPeterSiteSettingsRows,
  buildPeterTargetStoragePath,
  buildUserIdRemap,
  extractSourceStoragePath,
  remapRowForTargetSite,
} from "../../lib/migration/peter-migration-core.mjs"
import { DEFAULT_TIMELINE_TYPES } from "../../lib/timeline-event-types/site-scoped-fetch.mjs"

const args = new Set(process.argv.slice(2))
const APPLY = args.has("--apply")
const STAGE_DOMAIN = args.has("--stage-domain")

const SOURCE_URL =
  process.env.SOURCE_SUPABASE_URL || "https://ezubarddysizekmvlrzz.supabase.co"
const SOURCE_KEY = process.env.SOURCE_SUPABASE_SERVICE_ROLE_KEY || ""
const TARGET_URL =
  process.env.TARGET_SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://iyxztfezlmxluntvkotn.supabase.co"
const TARGET_KEY =
  process.env.TARGET_SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  ""

const BUCKET = "memorial-media"

function requireCreds() {
  if (!SOURCE_KEY || !TARGET_KEY) {
    console.error(
      "Missing required env vars: SOURCE_SUPABASE_SERVICE_ROLE_KEY and TARGET_SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SERVICE_ROLE_KEY).",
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

async function fetchAllRows(client, table, orderCol = "created_at") {
  const { data, error } = await client.from(table).select("*").order(orderCol, { ascending: true })
  if (error) throw new Error(`Failed to fetch ${table}: ${error.message}`)
  return data ?? []
}

async function uploadBufferToTarget(targetClient, objectPath, buffer, contentType) {
  if (!APPLY) {
    return `${TARGET_URL}/storage/v1/object/public/${BUCKET}/${objectPath}`
  }
  const { error } = await targetClient.storage.from(BUCKET).upload(objectPath, buffer, {
    contentType,
    upsert: true,
  })
  if (error) throw new Error(`Storage upload failed for ${objectPath}: ${error.message}`)
  const {
    data: { publicUrl },
  } = targetClient.storage.from(BUCKET).getPublicUrl(objectPath)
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

  // 1. Ensure target site row (`slug = 'peter'`).
  const { data: existingSite } = await target
    .from("sites")
    .select("id, slug, published_at")
    .eq("slug", PETER_SITE_SLUG)
    .maybeSingle()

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
      })
      .select("id")
      .single()
    if (siteErr) throw new Error(`Failed to create target site: ${siteErr.message}`)
    targetSiteId = insertedSite.id
  } else if (!targetSiteId) {
    targetSiteId = "00000000-0000-0000-0000-000000000000"
  }

  // 2. Users + profiles + site_memberships.
  const [sourceUsers, targetUsers, sourceProfiles, sourceMedia, sourceMessages, sourceComments, sourceHearts, sourceEventTypes, sourceEvents, sourceSettings] =
    await Promise.all([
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
    ])

  const { userIdMap, missingUsers } = buildUserIdRemap(sourceUsers, targetUsers)
  if (APPLY) {
    for (const u of missingUsers) {
      const { error } = await target.auth.admin.createUser({
        id: u.id,
        email: u.email,
        email_confirm: Boolean(u.email_confirmed_at),
        user_metadata: u.user_metadata ?? {},
      })
      if (error && !/already/i.test(error.message)) {
        throw new Error(`createUser failed for ${u.email}: ${error.message}`)
      }
    }

    const profileRows = sourceProfiles.map((p) => ({
      ...p,
      id: userIdMap.get(String(p.id)) ?? String(p.id),
    }))
    if (profileRows.length > 0) {
      const { error: profErr } = await target
        .from("profiles")
        .upsert(profileRows, { onConflict: "id" })
      if (profErr) throw new Error(`profiles upsert failed: ${profErr.message}`)
    }

    const membershipRows = sourceProfiles.map((p) => ({
      site_id: targetSiteId,
      user_id: userIdMap.get(String(p.id)) ?? String(p.id),
      role: p.role === "admin" || p.role === "memorial_admin" ? "memorial_admin" : "contributor",
      is_family: Boolean(p.is_family ?? p.role === "admin"),
      is_unmoderated: Boolean(p.is_unmoderated),
    }))
    if (membershipRows.length > 0) {
      const { error: memErr } = await target
        .from("site_memberships")
        .upsert(membershipRows, { onConflict: "site_id,user_id" })
      if (memErr) throw new Error(`site_memberships upsert failed: ${memErr.message}`)
    }
  }

  // 3. Upload canonical hero portrait + About portrait.
  const localHeroPath = resolve("reference/peter-nelson-memorial/public/peter-nelson-hero.png")
  const heroBuffer = readFileSync(localHeroPath)
  const targetHeroUrl = await uploadBufferToTarget(
    target,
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
      "peter/about-portrait.png",
      aboutBuffer,
      aboutResp.headers.get("content-type") || "image/png",
    )
  } else {
    console.warn(`[migrate-peter] Could not fetch legacy blob About portrait (${aboutResp.status}); falling back to hero portrait.`)
  }

  // 4. Copy media storage objects + thumbnails.
  const urlMap = new Map()
  let copiedStorageObjects = 0
  for (const row of sourceMedia) {
    for (const candidateUrl of [row.file_url, row.thumbnail_url]) {
      if (!candidateUrl || urlMap.has(candidateUrl)) continue
      const sourcePath = extractSourceStoragePath(candidateUrl, BUCKET)
      if (!sourcePath) continue
      const targetPath = buildPeterTargetStoragePath(sourcePath)
      let newUrl = `${TARGET_URL}/storage/v1/object/public/${BUCKET}/${targetPath}`
      if (APPLY) {
        const { data: blob, error: dlErr } = await source.storage.from(BUCKET).download(sourcePath)
        if (dlErr || !blob) {
          throw new Error(`Failed downloading source media ${sourcePath}: ${dlErr?.message ?? "empty"}`)
        }
        const buf = Buffer.from(await blob.arrayBuffer())
        newUrl = await uploadBufferToTarget(
          target,
          targetPath,
          buf,
          blob.type || "application/octet-stream",
        )
      }
      urlMap.set(candidateUrl, newUrl)
      copiedStorageObjects += 1
    }
  }

  // 5. Upsert content tables.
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
      bg_color: t.bg_color ?? t.color ?? "#e2e8f0",
      display_order: t.display_order ?? mergedEventTypesMap.size + 1,
    })
  }
  const remappedEventTypes = Array.from(mergedEventTypesMap.values())
  const remappedEvents = sourceEvents.map((row) =>
    remapRowForTargetSite(row, { siteId: targetSiteId, userIdMap, urlMap }),
  )

  const flipMin = sourceSettings.find((s) => s.key === "memory_flip_min_seconds")?.value ?? "3"
  const flipMax = sourceSettings.find((s) => s.key === "memory_flip_max_seconds")?.value ?? "6"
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

  console.table([
    { entity: "auth_users_missing", source: sourceUsers.length, plannedOrApplied: missingUsers.length },
    { entity: "profiles", source: sourceProfiles.length, plannedOrApplied: sourceProfiles.length },
    { entity: "storage_objects", source: urlMap.size, plannedOrApplied: copiedStorageObjects },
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
