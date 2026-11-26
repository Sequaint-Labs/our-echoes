// Pure ESM helpers for extracting storage bucket/object paths and
// signing `family_only` media URLs when `canViewFamily` is true.

export const MEMORIAL_MEDIA_BUCKET = "memorial-media"
export const FAMILY_MEDIA_BUCKET = "memorial-family-media"
export const ALL_MEDIA_BUCKETS = Object.freeze([
  FAMILY_MEDIA_BUCKET,
  MEMORIAL_MEDIA_BUCKET,
])
export const FAMILY_MEDIA_SIGNED_URL_TTL_SECONDS = 3600

function decodePathPart(raw) {
  const withoutQuery = raw.split(/[?#]/)[0] ?? ""
  if (!withoutQuery) return null
  try {
    return decodeURIComponent(withoutQuery)
  } catch {
    return withoutQuery
  }
}

export function extractStorageBucketAndPath(
  rawUrl,
  defaultBucket = MEMORIAL_MEDIA_BUCKET,
) {
  if (typeof rawUrl !== "string") return null
  const trimmed = rawUrl.trim()
  if (!trimmed) return null

  for (const candidateBucket of ALL_MEDIA_BUCKETS) {
    const marker = `/${candidateBucket}/`
    const markerIdx = trimmed.indexOf(marker)
    if (markerIdx !== -1) {
      const path = decodePathPart(trimmed.slice(markerIdx + marker.length))
      return path ? { bucket: candidateBucket, path } : null
    }
  }

  // Bare bucket-relative path (no scheme, no leading slash).
  if (!/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !trimmed.startsWith("/")) {
    for (const candidateBucket of ALL_MEDIA_BUCKETS) {
      const prefix = `${candidateBucket}/`
      if (trimmed.startsWith(prefix)) {
        const path = decodePathPart(trimmed.slice(prefix.length))
        return path ? { bucket: candidateBucket, path } : null
      }
    }
    const path = decodePathPart(trimmed)
    return path ? { bucket: defaultBucket, path } : null
  }

  return null
}

export function extractMemorialMediaObjectPath(
  rawUrl,
  bucket = MEMORIAL_MEDIA_BUCKET,
) {
  const extracted = extractStorageBucketAndPath(rawUrl, bucket)
  if (!extracted) return null
  return extracted.bucket === bucket ? extracted.path : null
}

/**
 * @param {any[]} items
 * @param {{
 *   canViewFamily?: boolean,
 *   storageClientFactory?: () => any,
 *   bucket?: string,
 *   expiresInSeconds?: number,
 * }} [options]
 */
export async function signFamilyOnlyMediaItemsWithDeps(
  items,
  {
    canViewFamily = false,
    storageClientFactory,
    bucket = MEMORIAL_MEDIA_BUCKET,
    expiresInSeconds = FAMILY_MEDIA_SIGNED_URL_TTL_SECONDS,
  } = {},
) {
  if (!Array.isArray(items) || items.length === 0 || !canViewFamily) {
    return items
  }

  const hasFamilyOnly = items.some((item) => item?.visibility === "family_only")
  if (!hasFamilyOnly || typeof storageClientFactory !== "function") {
    return items
  }

  let storageApi
  try {
    const client = storageClientFactory()
    storageApi = client?.storage?.from ? client.storage : null
  } catch {
    return items
  }

  if (!storageApi) {
    return items
  }

  const bucketApis = new Map()
  const getBucketApi = (targetBucket) => {
    if (!bucketApis.has(targetBucket)) {
      const api = storageApi.from(targetBucket)
      bucketApis.set(
        targetBucket,
        api && typeof api.createSignedUrl === "function" ? api : null,
      )
    }
    return bucketApis.get(targetBucket)
  }

  const signedCache = new Map()
  const signUrlIfBucketObject = async (url) => {
    if (typeof url !== "string" || !url) return url
    const extracted = extractStorageBucketAndPath(url, bucket)
    if (!extracted) return url

    const bucketApi = getBucketApi(extracted.bucket)
    if (!bucketApi) return url

    const cacheKey = `${extracted.bucket}:${extracted.path}`
    if (!signedCache.has(cacheKey)) {
      const pending = Promise.resolve()
        .then(() => bucketApi.createSignedUrl(extracted.path, expiresInSeconds))
        .then((res) => {
          if (res?.error || typeof res?.data?.signedUrl !== "string" || !res.data.signedUrl) {
            return null
          }
          return res.data.signedUrl
        })
        .catch(() => null)
      signedCache.set(cacheKey, pending)
    }

    const signedUrl = await signedCache.get(cacheKey)
    return signedUrl ?? url
  }

  return Promise.all(
    items.map(async (item) => {
      if (!item || item.visibility !== "family_only") return item
      const [signedFileUrl, signedThumbUrl] = await Promise.all([
        signUrlIfBucketObject(item.file_url),
        item.thumbnail_url ? signUrlIfBucketObject(item.thumbnail_url) : Promise.resolve(item.thumbnail_url),
      ])
      return {
        ...item,
        file_url: signedFileUrl,
        thumbnail_url: signedThumbUrl,
      }
    }),
  )
}
