import {
  FAMILY_MEDIA_SIGNED_URL_TTL_SECONDS as FAMILY_TTL_RAW,
  extractMemorialMediaObjectPath as extractPathRaw,
} from "@/lib/authz/family-media-urls.mjs"

/** Must match `scripts/003_setup_storage.sql` bucket id. */
export const MEMORIAL_MEDIA_BUCKET = "memorial-media" as const

export const FAMILY_MEDIA_SIGNED_URL_TTL_SECONDS: number = FAMILY_TTL_RAW

export function extractMemorialMediaObjectPath(
  rawUrl: string | null | undefined,
  bucket: string = MEMORIAL_MEDIA_BUCKET,
): string | null {
  return extractPathRaw(rawUrl, bucket)
}
