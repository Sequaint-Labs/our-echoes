#!/usr/bin/env node
// Renders the brand mark + landscape lockup at the standard Google Ads asset
// sizes, plus a few common fallbacks. Run with: pnpm exec node scripts/build-brand-ads.mjs

import { readFileSync, writeFileSync, mkdirSync } from "node:fs"
import { resolve, dirname } from "node:path"
import { fileURLToPath } from "node:url"
import sharp from "sharp"

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, "..")
const srcDir = resolve(root, "public/brand/ads/src")
const outDir = resolve(root, "public/brand/ads/png")

mkdirSync(outDir, { recursive: true })

const targets = [
  { src: "square.svg",              out: "echoes-square-128.png",                width: 128,  height: 128  },
  { src: "square.svg",              out: "echoes-square-256.png",                width: 256,  height: 256  },
  { src: "square.svg",              out: "echoes-square-512.png",                width: 512,  height: 512  },
  { src: "square.svg",              out: "echoes-square-1200.png",               width: 1200, height: 1200 },
  { src: "square-transparent.svg",  out: "echoes-square-transparent-512.png",    width: 512,  height: 512  },
  { src: "square-transparent.svg",  out: "echoes-square-transparent-1200.png",   width: 1200, height: 1200 },
  { src: "landscape.svg",           out: "echoes-landscape-600x150.png",         width: 600,  height: 150  },
  { src: "landscape.svg",           out: "echoes-landscape-1200x300.png",        width: 1200, height: 300  },
  { src: "landscape-transparent.svg", out: "echoes-landscape-transparent-1200x300.png", width: 1200, height: 300 },
]

for (const t of targets) {
  const buf = readFileSync(resolve(srcDir, t.src))
  const png = await sharp(buf, { density: 384 })
    .resize(t.width, t.height, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9 })
    .toBuffer()
  writeFileSync(resolve(outDir, t.out), png)
  console.log(`wrote ${t.out} (${t.width}x${t.height})`)
}

console.log("\nDone.")
