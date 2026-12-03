import "server-only"

import { createAdminClient } from "@/lib/supabase/admin"
import {
  FAMILY_MEDIA_BUCKET,
  FAMILY_MEDIA_SIGNED_URL_TTL_SECONDS,
  MEMORIAL_MEDIA_BUCKET,
  extractMemorialMediaObjectPath as extractMemorialMediaObjectPathRaw,
  extractStorageBucketAndPath as extractStorageBucketAndPathRaw,
  signFamilyOnlyMediaItemsWithDeps,
} from "./family-media-urls-core.mjs"

export {
  FAMILY_MEDIA_BUCKET,
  FAMILY_MEDIA_SIGNED_URL_TTL_SECONDS,
  MEMORIAL_MEDIA_BUCKET,
}

export function extractStorageBucketAndPath(
  rawUrl: string | null | undefined,
  defaultBucket: string = MEMORIAL_MEDIA_BUCKET,
): { bucket: string; path: string } | null {
  return extractStorageBucketAndPathRaw(rawUrl, defaultBucket)
}

export function extractMemorialMediaObjectPath(
  rawUrl: string | null | undefined,
  bucket: string = MEMORIAL_MEDIA_BUCKET,
): string | null {
  return extractMemorialMediaObjectPathRaw(rawUrl, bucket)
}

export async function signFamilyOnlyMediaItems<
  T extends {
    visibility: "public" | "family_only"
    file_url: string
    thumbnail_url: string | null
  },
>(
  items: T[],
  canViewFamily: boolean,
  expiresInSeconds: number = FAMILY_MEDIA_SIGNED_URL_TTL_SECONDS,
): Promise<T[]> {
  const signed = await signFamilyOnlyMediaItemsWithDeps(items, {
    canViewFamily,
    storageClientFactory: () => createAdminClient(),
    bucket: MEMORIAL_MEDIA_BUCKET,
    expiresInSeconds,
  })
  return signed as T[]
}
