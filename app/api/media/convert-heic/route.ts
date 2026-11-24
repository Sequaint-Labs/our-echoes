import { NextResponse } from "next/server"
import sharp from "sharp"
import { createClient } from "@/lib/supabase/server"

export const runtime = "nodejs"

const MAX_HEIC_INPUT_BYTES = 15 * 1024 * 1024 // 15MB

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 })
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
    const outputBuffer = await sharp(inputBuffer)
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
