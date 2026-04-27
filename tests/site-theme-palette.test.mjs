import test from "node:test"
import assert from "node:assert/strict"

import {
  TOKEN_KEYS,
  listPresets,
  getPresetById,
  getDefaultTheme,
  isValidHexColor,
  normalizeHex,
  mergeTheme,
  validateThemeShape,
  hexToHslTriplet,
  themeToCssVariables,
  themeToCssRuleBody,
  contrastRatio,
} from "../lib/site-theme/palette-core.mjs"

test("listPresets exposes the documented preset ids", () => {
  const ids = listPresets().map((p) => p.id)
  for (const expected of ["warm-classic", "soft-spring", "ocean", "monochrome", "dusk"]) {
    assert.ok(ids.includes(expected), `expected preset ${expected}`)
  }
})

test("preset round-trip: getPresetById returns a fresh tokens copy with all keys", () => {
  for (const preset of listPresets()) {
    const fetched = getPresetById(preset.id)
    assert.ok(fetched, `getPresetById(${preset.id}) returned null`)
    for (const key of TOKEN_KEYS) {
      assert.ok(isValidHexColor(fetched.tokens[key]), `preset ${preset.id} token ${key} invalid: ${fetched.tokens[key]}`)
    }
    fetched.tokens.primary = "#000000"
    const refetched = getPresetById(preset.id)
    assert.notStrictEqual(refetched.tokens.primary, "#000000", "tokens should be returned as a fresh copy")
  }
})

test("getDefaultTheme returns warm-classic with a complete token set", () => {
  const def = getDefaultTheme()
  assert.equal(def.preset, "warm-classic")
  for (const key of TOKEN_KEYS) {
    assert.ok(isValidHexColor(def.tokens[key]))
  }
})

test("isValidHexColor accepts #rgb and #rrggbb, rejects everything else", () => {
  assert.ok(isValidHexColor("#fff"))
  assert.ok(isValidHexColor("#FFFFFF"))
  assert.ok(isValidHexColor("#1a2b3c"))
  assert.ok(!isValidHexColor("fff"))
  assert.ok(!isValidHexColor("#ggg"))
  assert.ok(!isValidHexColor("#12345"))
  assert.ok(!isValidHexColor(""))
  assert.ok(!isValidHexColor(null))
  assert.ok(!isValidHexColor(undefined))
  assert.ok(!isValidHexColor(123))
})

test("normalizeHex expands shorthand and lowercases", () => {
  assert.equal(normalizeHex("#FFF"), "#ffffff")
  assert.equal(normalizeHex("#aBc"), "#aabbcc")
  assert.equal(normalizeHex("#1A2B3C"), "#1a2b3c")
  assert.equal(normalizeHex("nope"), null)
})

test("hexToHslTriplet matches known reference values", () => {
  // Pure red, green, blue, white, black, mid grey
  assert.equal(hexToHslTriplet("#ff0000"), "0 100% 50%")
  assert.equal(hexToHslTriplet("#00ff00"), "120 100% 50%")
  assert.equal(hexToHslTriplet("#0000ff"), "240 100% 50%")
  assert.equal(hexToHslTriplet("#ffffff"), "0 0% 100%")
  assert.equal(hexToHslTriplet("#000000"), "0 0% 0%")
  assert.equal(hexToHslTriplet("#808080"), "0 0% 50.2%")
  // Brand-ish brown
  const brown = hexToHslTriplet("#7a5535")
  assert.match(brown, /^\d+(?:\.\d+)? \d+(?:\.\d+)?% \d+(?:\.\d+)?%$/)
  assert.equal(hexToHslTriplet("not-a-color"), null)
})

test("mergeTheme: customTokens override preset; absent customs fall through; bad customs ignored", () => {
  const merged = mergeTheme("ocean", {
    primary: "#112233",
    foreground: "not-a-color",
  })
  assert.equal(merged.preset, "custom")
  assert.equal(merged.tokens.primary, "#112233")
  // foreground should still be the ocean default since the override was invalid
  const ocean = getPresetById("ocean")
  assert.equal(merged.tokens.foreground, ocean.tokens.foreground)
})

test("mergeTheme without overrides preserves the preset id", () => {
  const m1 = mergeTheme("soft-spring", null)
  assert.equal(m1.preset, "soft-spring")
  const m2 = mergeTheme("soft-spring", { primary: getPresetById("soft-spring").tokens.primary })
  assert.equal(m2.preset, "soft-spring")
})

test("mergeTheme falls back to default when preset id is unknown", () => {
  const merged = mergeTheme("does-not-exist", null)
  assert.equal(merged.preset, "warm-classic")
})

test("validateThemeShape accepts null, valid themes, and rejects malformed input", () => {
  assert.deepEqual(validateThemeShape(null), { ok: true, theme: null })
  assert.deepEqual(validateThemeShape(undefined), { ok: true, theme: null })

  const valid = validateThemeShape({
    preset: "ocean",
    tokens: getPresetById("ocean").tokens,
  })
  assert.equal(valid.ok, true)
  assert.equal(valid.theme.preset, "ocean")

  const bad1 = validateThemeShape("string")
  assert.equal(bad1.ok, false)

  const bad2 = validateThemeShape({ preset: "", tokens: {} })
  assert.equal(bad2.ok, false)

  const bad3 = validateThemeShape({
    preset: "custom",
    tokens: { ...getPresetById("ocean").tokens, primary: "purple" },
  })
  assert.equal(bad3.ok, false)
  assert.match(bad3.error, /primary/)
})

test("themeToCssVariables emits all primary tokens as hex colors", () => {
  const theme = getDefaultTheme()
  const vars = themeToCssVariables(theme)
  for (const key of TOKEN_KEYS) {
    assert.ok(vars[`--${key}`], `missing --${key}`)
    assert.ok(/^#[0-9a-f]{6}$/.test(vars[`--${key}`]), `--${key} not normalized hex: ${vars[`--${key}`]}`)
  }
  assert.equal(vars["--primary"], theme.tokens.primary)
})

test("themeToCssRuleBody returns a single-line declaration string", () => {
  const body = themeToCssRuleBody(getDefaultTheme())
  assert.match(body, /--primary:/)
  assert.match(body, /--background:/)
  // No newlines, ends with ; per declaration
  assert.ok(!body.includes("\n"))
})

test("contrastRatio between black and white is ~21", () => {
  const ratio = contrastRatio("#000000", "#ffffff")
  assert.ok(ratio > 20.9 && ratio < 21.1, `expected ~21, got ${ratio}`)
})
