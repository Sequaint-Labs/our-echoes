import test from "node:test"
import assert from "node:assert/strict"
import {
  normalizeSupportPromptMode,
  normalizeOriginVisibility,
  shouldRenderOriginSurface,
} from "../lib/origin-story/visibility.mjs"

test("normalizeOriginVisibility supports valid values", () => {
  assert.equal(normalizeOriginVisibility("off"), "off")
  assert.equal(normalizeOriginVisibility("light"), "light")
  assert.equal(normalizeOriginVisibility("full"), "full")
})

test("normalizeOriginVisibility falls back to light for unknown values", () => {
  assert.equal(normalizeOriginVisibility(""), "light")
  assert.equal(normalizeOriginVisibility("unknown"), "light")
  assert.equal(normalizeOriginVisibility(undefined), "light")
})

test("shouldRenderOriginSurface hides off state", () => {
  assert.equal(shouldRenderOriginSurface("off"), false)
  assert.equal(shouldRenderOriginSurface("light"), true)
  assert.equal(shouldRenderOriginSurface("full"), true)
})

test("normalizeSupportPromptMode supports valid values and fallback", () => {
  assert.equal(normalizeSupportPromptMode("off"), "off")
  assert.equal(normalizeSupportPromptMode("footer_only"), "footer_only")
  assert.equal(normalizeSupportPromptMode("footer_and_page"), "footer_and_page")
  assert.equal(normalizeSupportPromptMode("unknown"), "footer_and_page")
  assert.equal(normalizeSupportPromptMode(undefined), "footer_and_page")
})
