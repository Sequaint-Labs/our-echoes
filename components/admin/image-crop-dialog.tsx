"use client"

import { useCallback, useEffect, useState } from "react"
import Cropper, { type Area } from "react-easy-crop"
import { RotateCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Slider } from "@/components/ui/slider"

const MAX_EDGE = 2000

type ImageCropDialogProps = {
  open: boolean
  file: File | null
  defaultAspect?: number | null
  onCancel: () => void
  onConfirm: (file: File) => void
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  return await new Promise((resolve, reject) => {
    const img = new Image()
    img.addEventListener("load", () => resolve(img))
    img.addEventListener("error", (e) => reject(e))
    img.src = src
  })
}

function getOutputType(file: File): { mime: string; ext: string } {
  if (file.type === "image/png" || /\.png$/i.test(file.name)) {
    return { mime: "image/png", ext: "png" }
  }
  return { mime: "image/jpeg", ext: "jpg" }
}

function buildCroppedName(originalName: string, ext: string): string {
  const dot = originalName.lastIndexOf(".")
  const base = dot > 0 ? originalName.slice(0, dot) : originalName
  return `${base}-cropped.${ext}`
}

async function renderCroppedFile(
  file: File,
  area: Area,
  rotation: number,
): Promise<File> {
  const url = URL.createObjectURL(file)
  try {
    const image = await loadImage(url)
    const radians = (rotation * Math.PI) / 180

    // First, render the source rotated to a working canvas, then take the crop area.
    const sin = Math.abs(Math.sin(radians))
    const cos = Math.abs(Math.cos(radians))
    const rotW = image.width * cos + image.height * sin
    const rotH = image.width * sin + image.height * cos

    const work = document.createElement("canvas")
    work.width = rotW
    work.height = rotH
    const wctx = work.getContext("2d")
    if (!wctx) throw new Error("Could not get 2D context")
    wctx.translate(rotW / 2, rotH / 2)
    wctx.rotate(radians)
    wctx.drawImage(image, -image.width / 2, -image.height / 2)

    let cropW = Math.max(1, Math.round(area.width))
    let cropH = Math.max(1, Math.round(area.height))
    const cropX = Math.round(area.x)
    const cropY = Math.round(area.y)

    const longest = Math.max(cropW, cropH)
    let outW = cropW
    let outH = cropH
    if (longest > MAX_EDGE) {
      const scale = MAX_EDGE / longest
      outW = Math.max(1, Math.round(cropW * scale))
      outH = Math.max(1, Math.round(cropH * scale))
    }

    const out = document.createElement("canvas")
    out.width = outW
    out.height = outH
    const octx = out.getContext("2d")
    if (!octx) throw new Error("Could not get 2D context")
    octx.imageSmoothingQuality = "high"
    octx.drawImage(work, cropX, cropY, cropW, cropH, 0, 0, outW, outH)

    const { mime, ext } = getOutputType(file)
    const blob: Blob = await new Promise((resolve, reject) => {
      out.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("toBlob returned null"))),
        mime,
        mime === "image/jpeg" ? 0.92 : undefined,
      )
    })

    return new File([blob], buildCroppedName(file.name, ext), {
      type: mime,
      lastModified: Date.now(),
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function renderPreviewDataUrl(
  file: File,
  area: Area,
  rotation: number,
  maxEdge = 240,
): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const image = await loadImage(url)
    const radians = (rotation * Math.PI) / 180
    const sin = Math.abs(Math.sin(radians))
    const cos = Math.abs(Math.cos(radians))
    const rotW = image.width * cos + image.height * sin
    const rotH = image.width * sin + image.height * cos

    const work = document.createElement("canvas")
    work.width = rotW
    work.height = rotH
    const wctx = work.getContext("2d")
    if (!wctx) throw new Error("Could not get 2D context")
    wctx.translate(rotW / 2, rotH / 2)
    wctx.rotate(radians)
    wctx.drawImage(image, -image.width / 2, -image.height / 2)

    const cropW = Math.max(1, Math.round(area.width))
    const cropH = Math.max(1, Math.round(area.height))
    const longest = Math.max(cropW, cropH)
    const scale = longest > maxEdge ? maxEdge / longest : 1
    const outW = Math.max(1, Math.round(cropW * scale))
    const outH = Math.max(1, Math.round(cropH * scale))

    const out = document.createElement("canvas")
    out.width = outW
    out.height = outH
    const octx = out.getContext("2d")
    if (!octx) throw new Error("Could not get 2D context")
    octx.imageSmoothingQuality = "medium"
    octx.drawImage(
      work,
      Math.round(area.x),
      Math.round(area.y),
      cropW,
      cropH,
      0,
      0,
      outW,
      outH,
    )
    return out.toDataURL("image/jpeg", 0.8)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function ImageCropDialog({
  open,
  file,
  defaultAspect = 4 / 5,
  onCancel,
  onConfirm,
}: ImageCropDialogProps) {
  const [imageSrc, setImageSrc] = useState<string | null>(null)
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [rotation, setRotation] = useState(0)
  const [aspect, setAspect] = useState<number | null>(defaultAspect ?? null)
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null)
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!file) {
      setImageSrc(null)
      return
    }
    const url = URL.createObjectURL(file)
    setImageSrc(url)
    setCrop({ x: 0, y: 0 })
    setZoom(1)
    setRotation(0)
    setAspect(defaultAspect ?? null)
    setPreviewDataUrl(null)
    return () => URL.revokeObjectURL(url)
  }, [file, defaultAspect])

  const onCropComplete = useCallback((_: Area, areaPixels: Area) => {
    setCroppedAreaPixels(areaPixels)
  }, [])

  // Debounced live preview generation. Regenerates a small data URL each
  // time the user finishes a drag/zoom; both frame previews share the URL.
  useEffect(() => {
    if (!file || !croppedAreaPixels) return
    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const url = await renderPreviewDataUrl(file, croppedAreaPixels, rotation)
        if (!cancelled) setPreviewDataUrl(url)
      } catch {
        /* preview failure is non-fatal */
      }
    }, 120)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [file, croppedAreaPixels, rotation])

  const handleApply = async () => {
    if (!file || !croppedAreaPixels) return
    setBusy(true)
    try {
      const cropped = await renderCroppedFile(file, croppedAreaPixels, rotation)
      onConfirm(cropped)
    } catch (err) {
      console.error("Crop failed", err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o && !busy) onCancel()
      }}
    >
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Crop front page image</DialogTitle>
          <DialogDescription>
            The same image is shown as a 4:5 portrait oval on the front page and as
            a square on the About page. Use the previews below to keep the subject
            comfortably inside both frames.
          </DialogDescription>
        </DialogHeader>

        <div className="relative h-[400px] w-full overflow-hidden rounded-md bg-black">
          {imageSrc ? (
            <Cropper
              image={imageSrc}
              crop={crop}
              zoom={zoom}
              rotation={rotation}
              aspect={aspect ?? undefined}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onRotationChange={setRotation}
              onCropComplete={onCropComplete}
              showGrid
              cropShape="rect"
              objectFit="contain"
              restrictPosition={false}
            />
          ) : null}
        </div>

        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <Label htmlFor="crop-zoom" className="w-16 shrink-0 text-sm">
              Zoom
            </Label>
            <Slider
              id="crop-zoom"
              min={1}
              max={4}
              step={0.01}
              value={[zoom]}
              onValueChange={(v) => setZoom(v[0] ?? 1)}
              className="flex-1"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setRotation((r) => (r + 90) % 360)}
            >
              <RotateCw className="mr-1 h-4 w-4" />
              Rotate 90°
            </Button>
            <Button
              type="button"
              variant={aspect === 4 / 5 ? "default" : "outline"}
              size="sm"
              onClick={() => setAspect(4 / 5)}
            >
              Portrait 4:5
            </Button>
            <Button
              type="button"
              variant={aspect === 1 ? "default" : "outline"}
              size="sm"
              onClick={() => setAspect(1)}
            >
              Square 1:1
            </Button>
            <Button
              type="button"
              variant={aspect === null ? "default" : "outline"}
              size="sm"
              onClick={() => setAspect(null)}
            >
              Free crop
            </Button>
          </div>

          {/* Dual frame preview: oval (front page) + square (about page).
              Both use object-cover so they exactly mirror how the public
              pages render the same image. */}
          <div className="grid grid-cols-2 gap-4 pt-1">
            <div className="flex flex-col items-center gap-1.5">
              <div
                className="h-32 w-[6.4rem] overflow-hidden border-2 border-gold/40 bg-secondary/40 shadow"
                style={{ borderRadius: "50% / 40%" }}
                aria-label="Front page oval preview"
              >
                {previewDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={previewDataUrl}
                    alt=""
                    className="h-full w-full object-cover object-center"
                  />
                ) : null}
              </div>
              <span className="text-[11px] text-muted-foreground">
                Front page (oval)
              </span>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <div
                className="h-32 w-32 overflow-hidden rounded-lg border-2 border-gold/40 bg-secondary/40 shadow"
                aria-label="About page square preview"
              >
                {previewDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={previewDataUrl}
                    alt=""
                    className="h-full w-full object-cover object-center"
                  />
                ) : null}
              </div>
              <span className="text-[11px] text-muted-foreground">
                About page (square)
              </span>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleApply}
            disabled={busy || !croppedAreaPixels}
          >
            {busy ? "Applying..." : "Apply crop"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
