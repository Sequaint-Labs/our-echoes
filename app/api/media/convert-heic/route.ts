import { NextResponse } from "next/server"
import sharp from "sharp"

export const runtime = "nodejs"

const MAX_HEIC_INPUT_BYTES = 15 * 1024 * 1024 // 15MB
const MAX_CONVERSIONS_PER_WINDOW = 20
const RATE_WINDOW_MS = 10 * 60 * 1000 // 10 minutes
const MAX_INPUT_PIXELS = 40_000_000

const recentConversionsByIp = new Map<string, number[]>()

function extractClientIp(request: Request): string {
  const xff = request.headers.get("x-forwarded-for")
  if (xff) {
    const first = xff.split(",")[0]?.trim()
    if (first) return first
  }
  const realIp = request.headers.get("x-real-ip")?.trim()
  return realIp || "unknown"
}

function checkConversionRateLimit(ip: string, nowMs: number): boolean {
  const cutoff = nowMs - RATE_WINDOW_MS
  const existing = (recentConversionsByIp.get(ip) ?? []).filter((ts) => ts > cutoff)
  if (existing.length >= MAX_CONVERSIONS_PER_WINDOW) {
    recentConversionsByIp.set(ip, existing)
    return false
  }
  existing.push(nowMs)
  recentConversionsByIp.set(ip, existing)

  // Opportunistic prune so long-lived lambdas never accumulate stale IPs.
  if (recentConversionsByIp.size > 500) {
    for (const [key, timestamps] of recentConversionsByIp.entries()) {
      const fresh = timestamps.filter((ts) => ts > cutoff)
      if (fresh.length === 0) {
        recentConversionsByIp.delete(key)
      } else {
        recentConversionsByIp.set(key, fresh)
      }
    }
  }
  return true
}

function isAllowedSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin")
  if (!origin) return true
  const expectedHost = (
    request.headers.get("x-forwarded-host")
    || request.headers.get("host")
    || ""
  )
    .split(",")[0]
    .trim()
    .toLowerCase()
  if (!expectedHost) return false
  try {
    return new URL(origin).host.toLowerCase() === expectedHost
  } catch {
    return false
  }
}

export async function POST(request: Request) {
  try {
    if (!isAllowedSameOrigin(request)) {
      return NextResponse.json({ error: "Cross-origin requests are not allowed." }, { status: 403 })
    }

    const clientIp = extractClientIp(request)
    if (!checkConversionRateLimit(clientIp, Date.now())) {
      return NextResponse.json(
        { error: "Too many photo conversions. Please wait a moment and try again." },
        { status: 429 },
      )
    }

    const formData = await request.formData()
    const file = formData.get("file")
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "No file provided." }, { status: 400 })
    }

    if (file.size === 0 || file.size > MAX_HEIC_INPUT_BYTES) {
      return NextResponse.json(
        { error: "Image must be smaller than 15MB." },
        { status: 400 },
      )
    }

    const inputBuffer = Buffer.from(await file.arrayBuffer())
    // Note: .rotate() auto-orients from EXIF before sharp strips all EXIF/GPS metadata by default.
    const outputBuffer = await sharp(inputBuffer, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize({
        width: 2400,
        height: 2400,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 90 })
      .toBuffer()

    return new NextResponse(new Uint8Array(outputBuffer), {
      status: 200,
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "no-store",
      },
    })
  } catch (err) {
    console.error("[convert-heic] Conversion failed:", err)
    return NextResponse.json(
      {
        error:
          "Could not convert this HEIC photo automatically. Please export or screenshot it as JPG and try again.",
      },
      { status: 422 },
    )
  }
}
