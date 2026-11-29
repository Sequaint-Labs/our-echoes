"use server"

import JSZip from "jszip"
import { revalidatePath } from "next/cache"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { logActivity } from "@/lib/activity-log"
import { extractStorageBucketAndPath, MEMORIAL_MEDIA_BUCKET } from "@/lib/supabase/storage"
import {
  buildExportManifest,
  cancelSiteDeletionWithDeps,
  prepareSiteExportWithDeps,
  requestSiteDeletionWithDeps,
  SITE_EXPORT_MAX_BYTES,
  selfServiceErrorMessage,
} from "./site-self-service.mjs"
import { SITE_EXPORT_TABLES } from "@/lib/site-lifecycle/cascade.mjs"

export type DangerZoneResult =
  | { ok: true; siteId?: string; scheduledPurgeAt?: string | null; alreadyDeleted?: boolean }
  | { ok: false; error: string }

export type ExportResult =
  | { ok: true; downloadUrl: string; expiresAt: string; sizeBytes: number; mediaCount: number }
  | { ok: false; error: string }

function buildDeps() {
  return {
    adminClientFactory: () => createAdminClient(),
    logActivity: (params: Parameters<typeof logActivity>[0]) => logActivity(params),
  }
}

function parseStoragePath(publicUrl: string | null | undefined, bucket: string): string | null {
  if (typeof publicUrl !== "string" || !publicUrl) return null
  const marker = `/${bucket}/`
  const idx = publicUrl.indexOf(marker)
  if (idx === -1) return null
  const tail = publicUrl.slice(idx + marker.length)
  const q = tail.indexOf("?")
  return q === -1 ? tail : tail.slice(0, q)
}

const EXPORT_BUCKET = "site-exports"

/**
 * Build a zip archive of every site-scoped table + storage object the
 * memorial owner has access to, upload it to a private storage bucket, and
 * return a 1-hour signed URL.
 *
 * The implementation is server-only and intentionally streams nothing yet —
 * it builds the zip in memory because Supabase Storage's upload API expects a
 * Blob/Buffer. Sites with media exceeding SITE_EXPORT_MAX_BYTES are rejected
 * with a clear error so platform support can intervene.
 */
export async function exportSiteData(input: { siteId: string }): Promise<ExportResult> {
  const supabase = await createClient()
  const prep = (await prepareSiteExportWithDeps({ authClient: supabase, ...buildDeps() }, input)) as
    | { ok: true; siteId: string; site: { id: string; slug: string; name: string | null }; caller: { userId: string; role: string } }
    | { ok: false; error: string }
  if (!prep.ok) return prep

  const admin = createAdminClient()
  const zip = new JSZip()
  const tableCounts: Record<string, number> = {}

  for (const tableName of SITE_EXPORT_TABLES) {
    try {
      const { data, error } = await admin.from(tableName).select("*").eq("site_id", prep.site.id)
      if (error) {
        // Schema cache misses for newer tables -- skip with a 0 count.
        tableCounts[tableName] = 0
        continue
      }
      const rows = data ?? []
      tableCounts[tableName] = rows.length
      const ndjson = rows.map((row) => JSON.stringify(row)).join("\n") + (rows.length ? "\n" : "")
      zip.file(`tables/${tableName}.ndjson`, ndjson)
    } catch {
      tableCounts[tableName] = 0
    }
  }

  // Media: collect storage paths from the media table for this site.
  let mediaCount = 0
  let totalBytes = 0
  try {
    const { data: mediaRows } = await admin
      .from("media")
      .select("id, file_url, thumbnail_url")
      .eq("site_id", prep.site.id)
    const seen = new Set<string>()
    const targets: Array<{ bucket: string; path: string }> = []
    for (const row of mediaRows ?? []) {
      for (const rawUrl of [row.file_url, row.thumbnail_url]) {
        const extracted = extractStorageBucketAndPath(rawUrl, MEMORIAL_MEDIA_BUCKET)
        if (!extracted) continue
        const key = `${extracted.bucket}:${extracted.path}`
        if (seen.has(key)) continue
        seen.add(key)
        targets.push(extracted)
      }
    }
    for (const { bucket, path } of targets) {
      const { data, error } = await admin.storage.from(bucket).download(path)
      if (error || !data) continue
      const buf = Buffer.from(await data.arrayBuffer())
      totalBytes += buf.byteLength
      if (totalBytes > SITE_EXPORT_MAX_BYTES) {
        return { ok: false, error: selfServiceErrorMessage("too_large") }
      }
      zip.file(`media/${path}`, buf)
      mediaCount += 1
    }
  } catch (err) {
    console.error("[danger-zone] media collection failed:", err)
  }

  const manifest = buildExportManifest({
    site: prep.site,
    generatedAt: new Date(),
    caller: prep.caller,
    tableCounts,
    mediaCount,
    totalBytes,
  })
  zip.file("manifest.json", JSON.stringify(manifest, null, 2))

  const zipBuffer = await zip.generateAsync({ type: "nodebuffer" })

  const exportPath = `${prep.site.slug}/${Date.now()}-export.zip`
  // Best-effort bucket creation; ignored if it already exists.
  try {
    await admin.storage.createBucket(EXPORT_BUCKET, { public: false })
  } catch {
    // already exists
  }
  const upload = await admin.storage
    .from(EXPORT_BUCKET)
    .upload(exportPath, zipBuffer, {
      contentType: "application/zip",
      upsert: true,
    })
  if (upload.error) {
    return { ok: false, error: `Failed to upload export: ${upload.error.message}` }
  }

  const signed = await admin.storage.from(EXPORT_BUCKET).createSignedUrl(exportPath, 60 * 60)
  if (signed.error || !signed.data) {
    return { ok: false, error: `Failed to sign export URL: ${signed.error?.message ?? "unknown"}` }
  }

  return {
    ok: true,
    downloadUrl: signed.data.signedUrl,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    sizeBytes: zipBuffer.byteLength,
    mediaCount,
  }
}

export async function requestSiteDeletion(input: {
  siteId: string
  slugConfirmation: string
  attestations: {
    iAmTheOwner: boolean
    understandPermanent: boolean
    exportedIfNeeded: boolean
  }
}): Promise<DangerZoneResult> {
  const supabase = await createClient()
  const result = (await requestSiteDeletionWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as DangerZoneResult
  if (result.ok) {
    revalidatePath("/admin")
    revalidatePath("/admin/danger-zone")
  }
  return result
}

export async function cancelSiteDeletion(input: { siteId: string }): Promise<DangerZoneResult> {
  const supabase = await createClient()
  const result = (await cancelSiteDeletionWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as DangerZoneResult
  if (result.ok) {
    revalidatePath("/admin")
    revalidatePath("/admin/danger-zone")
  }
  return result
}
