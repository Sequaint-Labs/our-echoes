// Pure ESM helpers for extracting `memorial-media` storage object paths and
// signing `family_only` media URLs when `canViewFamily` is true.

export const MEMORIAL_MEDIA_BUCKET = "memorial-media"
export const FAMILY_MEDIA_SIGNED_URL_TTL_SECONDS = 3600

export function extractMemorialMediaObjectPath(
  rawUrl,
  bucket = MEMORIAL_MEDIA_BUCKET,
) {
  if (typeof rawUrl !== "string") return null
  const trimmed = rawUrl.trim()
  if (!trimmed) return null

  const marker = `/${bucket}/`
  const markerIdx = trimmed.indexOf(marker)
  if (markerIdx !== -1) {
    const afterMarker = trimmed.slice(markerIdx + marker.length)
    const withoutQuery = afterMarker.split(/[?#]/)[0] ?? ""
    if (!withoutQuery) return null
    try {
      return decodeURIComponent(withoutQuery)
    } catch {
      return withoutQuery
    }
  }

  // Bare bucket-relative path (no scheme, no leading slash).
  if (!/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !trimmed.startsWith("/")) {
    const withoutQuery = trimmed.split(/[?#]/)[0] ?? ""
    return withoutQuery || null
  }

  return null
}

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

  let bucketApi
  try {
    const client = storageClientFactory()
    bucketApi = client?.storage?.from ? client.storage.from(bucket) : null
  } catch {
    return items
  }

  if (!bucketApi || typeof bucketApi.createSignedUrl !== "function") {
    return items
  }

  const signedCache = new Map()
  const signUrlIfBucketObject = async (url) => {
    if (typeof url !== "string" || !url) return url
    const objectPath = extractMemorialMediaObjectPath(url, bucket)
    if (!objectPath) return url

    if (!signedCache.has(objectPath)) {
      const pending = Promise.resolve()
        .then(() => bucketApi.createSignedUrl(objectPath, expiresInSeconds))
        .then((res) => {
          if (res?.error || typeof res?.data?.signedUrl !== "string" || !res.data.signedUrl) {
            return null
          }
          return res.data.signedUrl
        })
        .catch(() => null)
      signedCache.set(objectPath, pending)
    }

    const signedUrl = await signedCache.get(objectPath)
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
