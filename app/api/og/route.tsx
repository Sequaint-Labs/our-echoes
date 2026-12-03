import { ImageResponse } from "next/og"
import { headers } from "next/headers"
import { getMemorialBasics } from "@/lib/site-settings/memorial-basics"
import { getTenantRequestContextFromHeaders } from "@/lib/tenancy/request-context"
import { getSiteBySlug } from "@/lib/tenancy/site-resolver"
import {
  formatMemorialLifeDates,
  isSiteSafeForPublicUnfurl,
  resolveSafePortraitUrl,
} from "@/lib/seo/memorial-metadata-core.mjs"

export const runtime = "nodejs"

const CARD_WIDTH = 1200
const CARD_HEIGHT = 630

const SUPPORTED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
])

async function fetchSafePortraitDataUri(url: string | null): Promise<string | null> {
  if (!url) return null
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 2500)
  try {
    const response = await fetch(url, { signal: controller.signal, redirect: "error" })
    if (!response.ok) return null
    const contentType = (response.headers.get("content-type") ?? "")
      .split(";")[0]
      .trim()
      .toLowerCase()
    if (!SUPPORTED_IMAGE_TYPES.has(contentType)) return null
    const buf = await response.arrayBuffer()
    if (buf.byteLength === 0 || buf.byteLength > 8 * 1024 * 1024) return null
    const base64 = Buffer.from(buf).toString("base64")
    return `data:${contentType};base64,${base64}`
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

function renderBrandCard(noindex: boolean) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          backgroundColor: "#FAF6F1",
          padding: "36px",
          fontFamily: "Georgia, serif",
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            border: "2px solid #D8C39E",
            borderRadius: "16px",
            backgroundColor: "#FDFBF7",
            padding: "48px",
          }}
        >
          <div
            style={{
              width: "72px",
              height: "2px",
              backgroundColor: "#C5A572",
              marginBottom: "28px",
              display: "flex",
            }}
          />
          <div
            style={{
              fontSize: "58px",
              fontWeight: 600,
              color: "#4A3B2C",
              letterSpacing: "-0.01em",
              marginBottom: "18px",
              display: "flex",
            }}
          >
            OurEchoes.org
          </div>
          <div
            style={{
              fontSize: "26px",
              color: "#7A6A58",
              textAlign: "center",
              maxWidth: "760px",
              lineHeight: 1.45,
              display: "flex",
            }}
          >
            Respectful memorial spaces where families and friends preserve the memories that matter.
          </div>
          <div
            style={{
              width: "72px",
              height: "2px",
              backgroundColor: "#C5A572",
              marginTop: "32px",
              display: "flex",
            }}
          />
        </div>
      </div>
    ),
    {
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      headers: noindex
        ? {
            "Cache-Control": "private, no-store, max-age=0",
            "X-Robots-Tag": "noindex, nofollow",
          }
        : {
            "Cache-Control": "public, max-age=3600, s-maxage=3600",
          },
    },
  )
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const querySlug = searchParams.get("site")?.trim().toLowerCase() || null
  const headerStore = await headers()
  const tenantCtx = getTenantRequestContextFromHeaders(headerStore)
  const slug = querySlug || tenantCtx.tenantSlug || null

  if (!slug) {
    return renderBrandCard(false)
  }

  const site = await getSiteBySlug(slug)
  if (!site || !isSiteSafeForPublicUnfurl(site)) {
    return renderBrandCard(true)
  }

  const basics = await getMemorialBasics(site.id)
  const personName = (basics.memorialName ?? site.name ?? site.slug).trim() || "Memorial"
  const dateRange = formatMemorialLifeDates(basics)
  const safeHeroUrl = resolveSafePortraitUrl(basics.heroImageUrl)
  const portraitDataUri = await fetchSafePortraitDataUri(safeHeroUrl)
  const initial = personName.charAt(0).toUpperCase() || "M"

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          backgroundColor: "#FAF6F1",
          padding: "32px",
          fontFamily: "Georgia, serif",
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            border: "2px solid #D8C39E",
            borderRadius: "16px",
            backgroundColor: "#FDFBF7",
            padding: "48px 56px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              height: "100%",
              flex: 1,
              paddingRight: "44px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <div
                style={{
                  width: "40px",
                  height: "2px",
                  backgroundColor: "#C5A572",
                  display: "flex",
                }}
              />
              <span
                style={{
                  fontSize: "24px",
                  color: "#8B7355",
                  letterSpacing: "0.04em",
                }}
              >
                Celebrating the Life of
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div
                style={{
                  fontSize: personName.length > 26 ? "52px" : "64px",
                  fontWeight: 700,
                  color: "#4A3B2C",
                  lineHeight: 1.12,
                  display: "flex",
                }}
              >
                {personName}
              </div>
              {dateRange ? (
                <div
                  style={{
                    fontSize: "26px",
                    color: "#7A6A58",
                    display: "flex",
                  }}
                >
                  {dateRange}
                </div>
              ) : null}
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                fontSize: "20px",
                color: "#9A8467",
              }}
            >
              <span>OurEchoes.org</span>
            </div>
          </div>

          <div
            style={{
              width: "280px",
              height: "350px",
              borderRadius: "140px",
              border: "4px solid #D8C39E",
              backgroundColor: "#F2EAE0",
              overflow: "hidden",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            {portraitDataUri ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={portraitDataUri}
                alt={personName}
                width={280}
                height={350}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                }}
              />
            ) : (
              <div
                style={{
                  fontSize: "96px",
                  color: "#B89B67",
                  fontWeight: 400,
                  display: "flex",
                }}
              >
                {initial}
              </div>
            )}
          </div>
        </div>
      </div>
    ),
    {
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      headers: {
        "Cache-Control": "public, max-age=900, s-maxage=900, stale-while-revalidate=3600",
      },
    },
  )
}
