export const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024 // 10MB
export const MAX_VIDEO_UPLOAD_BYTES = 50 * 1024 * 1024 // 50MB (aligned with Supabase Storage)

const HEIC_EXT_RE = /\.(heic|heif)$/i
const IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|avif|heic|heif)$/i
const VIDEO_EXT_RE = /\.(mp4|mov|webm|m4v|quicktime)$/i

/**
 * @param {{ name?: string, type?: string }} file
 */
export function isHeicFile(file) {
  if (!file || typeof file !== "object") return false
  const mime = String(file.type ?? "").toLowerCase()
  const name = String(file.name ?? "")
  return mime === "image/heic" || mime === "image/heif" || HEIC_EXT_RE.test(name)
}

/**
 * Validate a candidate upload file cleanly on both client & unit tests.
 * @param {{ name?: string, type?: string, size?: number }} file
 */
export function validateMediaFile(file) {
  if (!file || typeof file !== "object") {
    return { ok: false, error: "Invalid file selected." }
  }
  const name = String(file.name ?? "file")
  const mime = String(file.type ?? "").toLowerCase()
  const size = Number(file.size ?? 0)

  const isVideo = mime.startsWith("video/") || (!mime && VIDEO_EXT_RE.test(name))
  const isImage =
    mime.startsWith("image/") || isHeicFile(file) || (!mime && IMAGE_EXT_RE.test(name))

  if (!isImage && !isVideo) {
    return { ok: false, error: `${name} is not a supported image or video format.` }
  }

  const maxSize = isVideo ? MAX_VIDEO_UPLOAD_BYTES : MAX_IMAGE_UPLOAD_BYTES
  if (size > maxSize) {
    return {
      ok: false,
      error: `${name} is too large (max ${isVideo ? "50MB" : "10MB"}).`,
    }
  }

  return { ok: true, kind: isVideo ? "video" : "image" }
}
