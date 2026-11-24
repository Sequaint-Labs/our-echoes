"use client"

import { isHeicFile } from "./client-image-prep-core.mjs"

const MAX_DIMENSION = 2400

function replaceExtensionWithJpg(filename: string): string {
  const stem = filename.replace(/\.[^.]+$/, "").trim() || "photo"
  return `${stem}.jpg`
}

async function reencodeViaCanvas(file: File, targetMime: "image/jpeg" | "image/png"): Promise<File> {
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(MAX_DIMENSION / bitmap.width, MAX_DIMENSION / bitmap.height, 1)
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("Canvas unavailable")
    ctx.drawImage(bitmap, 0, 0, width, height)

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), targetMime, targetMime === "image/jpeg" ? 0.9 : undefined),
    )
    if (!blob) throw new Error("Canvas encoding failed")
    const outName = targetMime === "image/png" ? file.name : replaceExtensionWithJpg(file.name)
    return new File([blob], outName, { type: targetMime })
  } finally {
    bitmap.close()
  }
}

/**
 * Prepare an image file before uploading:
 * - Converts `.heic`/`.heif` images to JPEG (trying browser decoder first, then `/api/media/convert-heic`).
 * - Re-encodes JPEG/PNG/WebP through `<canvas>` so EXIF GPS & camera metadata are stripped before storage.
 */
export async function prepareImageForUpload(file: File): Promise<File> {
  if (isHeicFile(file)) {
    try {
      return await reencodeViaCanvas(file, "image/jpeg")
    } catch {
      const formData = new FormData()
      formData.append("file", file)
      const res = await fetch("/api/media/convert-heic", {
        method: "POST",
        body: formData,
      })
      if (!res.ok) {
        const payload = await res.json().catch(() => null)
        throw new Error(
          payload?.error
            || "Could not convert HEIC photo automatically. Please try a JPG or PNG image.",
        )
      }
      const blob = await res.blob()
      return new File([blob], replaceExtensionWithJpg(file.name), {
        type: "image/jpeg",
      })
    }
  }

  // Leave animated GIFs untouched; re-encode static JPEG/PNG/WebP to strip EXIF GPS.
  if (file.type === "image/gif" || /\.gif$/i.test(file.name)) {
    return file
  }

  const targetMime =
    file.type === "image/png" || /\.png$/i.test(file.name) ? "image/png" : "image/jpeg"
  try {
    return await reencodeViaCanvas(file, targetMime)
  } catch {
    return file
  }
}
