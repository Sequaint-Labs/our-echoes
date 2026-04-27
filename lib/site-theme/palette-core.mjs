// Pure-ESM core for per-site color palette logic.
//
// This module is dependency-free and side-effect-free so it can be unit-
// tested with `node:test` and re-used from server actions, server
// components, and (where helpful) the client palette editor without
// pulling Next.js or Supabase into the import graph.
//
// The repo uses CSS variables in app/globals.css that hold full color
// values (oklch by default). Per-site palettes override those variables
// at the :root level by injecting a <style> block from the layout. We
// emit the token's hex value directly, which is a valid CSS color and
// drops cleanly into Tailwind's `var(--primary)` expansion. A pure
// hex<->HSL helper is included because hex/HSL math is useful for
// previews and contrast warnings.

/**
 * @typedef {{
 *   primary: string,
 *   background: string,
 *   card: string,
 *   muted: string,
 *   border: string,
 *   foreground: string,
 *   accent: string,
 * }} ThemeTokens
 *
 * @typedef {{
 *   preset: string,
 *   tokens: ThemeTokens,
 * }} Theme
 */

export const TOKEN_KEYS = /** @type {const} */ ([
  "primary",
  "background",
  "card",
  "muted",
  "border",
  "foreground",
  "accent",
  "gold",
])

export const TOKEN_DESCRIPTIONS = {
  primary: "Primary — links, buttons, hero accents.",
  background: "Background — the page canvas behind everything.",
  card: "Card — surfaces for memorial cards and panels.",
  muted: "Muted — subtle backgrounds for grouped sections.",
  border: "Border — divider lines and card outlines.",
  foreground: "Foreground — main body text color.",
  accent: "Accent — small flourishes and highlights.",
  gold: "Gold — decorative dividers, separators, and ring borders.",
}

// The "warm-classic" preset is the platform default. Hex values are
// hand-tuned from the oklch values in app/globals.css so a user who
// picks "warm-classic" matches the unthemed look closely enough that
// the visual difference is imperceptible.
const PRESETS_LIST = [
  {
    id: "warm-classic",
    label: "Warm classic",
    description: "Cream, sepia, and gold — the OurEchoes default.",
    tokens: {
      primary: "#7a5535",
      background: "#fbf6ea",
      card: "#fdfaf1",
      muted: "#ede2c9",
      border: "#dcc99c",
      foreground: "#5a3f25",
      accent: "#d4a85a",
      gold: "#d4a85a",
    },
  },
  {
    id: "soft-spring",
    label: "Soft spring",
    description: "Gentle mint and sage with cream and forest text.",
    tokens: {
      primary: "#3f6b54",
      background: "#f4f7f0",
      card: "#fbfdf7",
      muted: "#e1ead9",
      border: "#c5d4bb",
      foreground: "#2c4435",
      accent: "#8aae8c",
      gold: "#b8a160",
    },
  },
  {
    id: "ocean",
    label: "Ocean",
    description: "Cool blues and teals over an off-white sky.",
    tokens: {
      primary: "#2f5b78",
      background: "#f1f6f9",
      card: "#fbfdfe",
      muted: "#dde9ef",
      border: "#bccfdb",
      foreground: "#1f3a4d",
      accent: "#5e9bb5",
      gold: "#c9a96a",
    },
  },
  {
    id: "monochrome",
    label: "Monochrome",
    description: "Warm greys, near-black ink, off-white paper.",
    tokens: {
      primary: "#3a3a3a",
      background: "#f6f4f1",
      card: "#fdfcfa",
      muted: "#e5e2dc",
      border: "#cac6bd",
      foreground: "#1f1d1b",
      accent: "#8a8680",
      gold: "#a89070",
    },
  },
  {
    id: "dusk",
    label: "Dusk",
    description: "Deep mauve and plum on warm ivory.",
    tokens: {
      primary: "#6b3f5b",
      background: "#f6efef",
      card: "#fbf6f6",
      muted: "#e7d8de",
      border: "#cab3bd",
      foreground: "#3d2533",
      accent: "#a07c93",
      gold: "#b89262",
    },
  },
]

const PRESET_INDEX = new Map(PRESETS_LIST.map((p) => [p.id, p]))

export function listPresets() {
  return PRESETS_LIST.map((p) => ({
    id: p.id,
    label: p.label,
    description: p.description,
    tokens: { ...p.tokens },
  }))
}

export function getPresetById(id) {
  const preset = PRESET_INDEX.get(id)
  if (!preset) return null
  return {
    id: preset.id,
    label: preset.label,
    description: preset.description,
    tokens: { ...preset.tokens },
  }
}

export const DEFAULT_PRESET_ID = "warm-classic"

export function getDefaultTheme() {
  const preset = getPresetById(DEFAULT_PRESET_ID)
  if (!preset) {
    throw new Error("Default preset is missing")
  }
  return { preset: preset.id, tokens: { ...preset.tokens } }
}

const HEX_PATTERN = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/

export function isValidHexColor(value) {
  return typeof value === "string" && HEX_PATTERN.test(value)
}

/**
 * Normalize a hex string (case + 3->6 digit expansion). Returns null on
 * invalid input.
 */
export function normalizeHex(value) {
  if (!isValidHexColor(value)) return null
  const trimmed = value.trim().toLowerCase()
  if (trimmed.length === 4) {
    const [, r, g, b] = trimmed
    return `#${r}${r}${g}${g}${b}${b}`
  }
  return trimmed
}

export function mergeTheme(presetId, customTokens) {
  const preset = getPresetById(presetId) ?? getPresetById(DEFAULT_PRESET_ID)
  if (!preset) {
    throw new Error("No preset available to merge from")
  }
  const tokens = { ...preset.tokens }
  let overridden = false
  if (customTokens && typeof customTokens === "object") {
    for (const key of TOKEN_KEYS) {
      const incoming = customTokens[key]
      if (typeof incoming === "string" && isValidHexColor(incoming)) {
        const norm = normalizeHex(incoming)
        if (norm && norm !== tokens[key]) {
          tokens[key] = norm
          overridden = true
        }
      }
    }
  }
  return {
    preset: overridden ? "custom" : preset.id,
    tokens,
  }
}

export function validateThemeShape(value) {
  if (value === null || value === undefined) {
    return { ok: true, theme: null }
  }
  if (typeof value !== "object") {
    return { ok: false, error: "Theme must be an object or null." }
  }
  const presetRaw = /** @type {any} */ (value).preset
  if (typeof presetRaw !== "string" || presetRaw.length === 0) {
    return { ok: false, error: "Theme.preset must be a non-empty string." }
  }
  const tokensRaw = /** @type {any} */ (value).tokens
  if (!tokensRaw || typeof tokensRaw !== "object") {
    return { ok: false, error: "Theme.tokens must be an object." }
  }
  const tokens = /** @type {any} */ ({})
  for (const key of TOKEN_KEYS) {
    const v = tokensRaw[key]
    if (!isValidHexColor(v)) {
      // Back-compat: themes saved before the `gold` token existed should
      // be accepted by falling back to the accent value rather than
      // rejecting the whole theme.
      if (key === "gold" && isValidHexColor(tokensRaw.accent)) {
        tokens.gold = normalizeHex(tokensRaw.accent)
        continue
      }
      return { ok: false, error: `Theme.tokens.${key} must be a hex color (got ${JSON.stringify(v)}).` }
    }
    tokens[key] = normalizeHex(v)
  }
  const knownPreset = PRESET_INDEX.has(presetRaw)
  const preset = knownPreset || presetRaw === "custom" ? presetRaw : "custom"
  return { ok: true, theme: { preset, tokens } }
}

/**
 * Hex (#rrggbb or #rgb) -> HSL channel triplet "h s% l%".
 * Pure math; no rounding surprises beyond standard conversion.
 */
export function hexToHslTriplet(hex) {
  const norm = normalizeHex(hex)
  if (!norm) return null
  const r = parseInt(norm.slice(1, 3), 16) / 255
  const g = parseInt(norm.slice(3, 5), 16) / 255
  const b = parseInt(norm.slice(5, 7), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  let h = 0
  let s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0)
        break
      case g:
        h = (b - r) / d + 2
        break
      case b:
        h = (r - g) / d + 4
        break
    }
    h *= 60
  }
  const hh = Math.round(h * 10) / 10
  const ss = Math.round(s * 1000) / 10
  const ll = Math.round(l * 1000) / 10
  return `${hh} ${ss}% ${ll}%`
}

/**
 * themeToCssVariables: build the {"--primary": "#hex", ...} map used by
 * the layout injector. Values are emitted as hex (a valid CSS color)
 * because the platform's :root variables are full color values rather
 * than HSL triplets.
 */
export function themeToCssVariables(theme) {
  const out = {}
  if (!theme || !theme.tokens) return out
  for (const key of TOKEN_KEYS) {
    const value = theme.tokens[key]
    if (typeof value === "string" && isValidHexColor(value)) {
      out[`--${key}`] = normalizeHex(value)
    }
  }
  // Lock in a sensible primary-foreground for buttons so the platform
  // default (cream-on-brown) does not clash with darker custom palettes.
  if (out["--primary"] && out["--background"]) {
    out["--primary-foreground"] = out["--background"]
  }
  if (out["--card"]) {
    out["--card-foreground"] = out["--foreground"] ?? "#222222"
    out["--popover"] = out["--card"]
    out["--popover-foreground"] = out["--foreground"] ?? "#222222"
  }
  if (out["--muted"]) {
    out["--muted-foreground"] = out["--foreground"] ?? "#444444"
    out["--secondary"] = out["--muted"]
    out["--secondary-foreground"] = out["--foreground"] ?? "#222222"
  }
  if (out["--border"]) {
    out["--input"] = out["--border"]
    out["--ring"] = out["--accent"] ?? out["--primary"]
  }
  if (out["--accent"]) {
    out["--accent-foreground"] = out["--foreground"] ?? "#222222"
  }
  return out
}

/**
 * Build the inline CSS rule body used for the injected <style> block.
 * Returns just the declaration list (caller wraps in :root { ... }).
 */
export function themeToCssRuleBody(theme) {
  const vars = themeToCssVariables(theme)
  return Object.entries(vars)
    .map(([k, v]) => `${k}: ${v};`)
    .join(" ")
}

/**
 * WCAG relative luminance (0..1). Used by contrast hints.
 */
function relativeLuminance(hex) {
  const norm = normalizeHex(hex)
  if (!norm) return null
  const channels = [norm.slice(1, 3), norm.slice(3, 5), norm.slice(5, 7)].map((h) => {
    const c = parseInt(h, 16) / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
}

export function contrastRatio(hexA, hexB) {
  const la = relativeLuminance(hexA)
  const lb = relativeLuminance(hexB)
  if (la === null || lb === null) return null
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la]
  return (hi + 0.05) / (lo + 0.05)
}
