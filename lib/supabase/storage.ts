import {
  FAMILY_MEDIA_BUCKET as FAMILY_BUCKET_RAW,
  FAMILY_MEDIA_SIGNED_URL_TTL_SECONDS as FAMILY_TTL_RAW,
  extractMemorialMediaObjectPath as extractPathRaw,
  extractStorageBucketAndPath as extractBucketAndPathRaw,
} from "@/lib/authz/family-media-urls-core.mjs"

/** Must match `scripts/003_setup_storage.sql` bucket id. */
export const MEMORIAL_MEDIA_BUCKET = "memorial-media" as const

/** Private bucket for `visibility = 'family_only'` media uploads. */
export const FAMILY_MEDIA_BUCKET = FAMILY_BUCKET_RAW as "memorial-family-media"

export const FAMILY_MEDIA_SIGNED_URL_TTL_SECONDS: number = FAMILY_TTL_RAW

export function extractStorageBucketAndPath(
  rawUrl: string | null | undefined,
  defaultBucket: string = MEMORIAL_MEDIA_BUCKET,
): { bucket: string; path: string } | null {
  return extractBucketAndPathRaw(rawUrl, defaultBucket)
}

export function extractMemorialMediaObjectPath(
  rawUrl: string | null | undefined,
  bucket: string = MEMORIAL_MEDIA_BUCKET,
): string | null {
  return extractPathRaw(rawUrl, bucket)
}
