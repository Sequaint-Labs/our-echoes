import { test } from "node:test"
import assert from "node:assert/strict"
import {
  memorialDisplayName,
  memorialFamiliarName,
} from "../lib/site-display/memorial-display-name.ts"

test("prefers memorialName when present", () => {
  assert.equal(
    memorialDisplayName({
      memorialName: "Alex Ander Rutherford",
      fallbackSiteName: "Celebrating Alex",
      slug: "alex",
    }),
    "Alex Ander Rutherford",
  )
})

test("falls back to sites.name when memorialName is null/empty", () => {
  assert.equal(
    memorialDisplayName({
      memorialName: null,
      fallbackSiteName: "Celebrating Alex",
      slug: "alex",
    }),
    "Celebrating Alex",
  )
  assert.equal(
    memorialDisplayName({
      memorialName: "   ",
      fallbackSiteName: "Celebrating Alex",
      slug: "alex",
    }),
    "Celebrating Alex",
  )
})

test("falls back to slug when memorialName and fallbackSiteName are absent", () => {
  assert.equal(
    memorialDisplayName({
      memorialName: null,
      fallbackSiteName: null,
      slug: "alex",
    }),
    "alex",
  )
})

test("returns 'Memorial' when nothing is provided", () => {
  assert.equal(memorialDisplayName({}), "Memorial")
  assert.equal(
    memorialDisplayName({ memorialName: "", fallbackSiteName: "  ", slug: undefined }),
    "Memorial",
  )
})

test("ignores non-string inputs", () => {
  assert.equal(
    memorialDisplayName({
      memorialName: undefined,
      fallbackSiteName: undefined,
      slug: "fallback-slug",
    }),
    "fallback-slug",
  )
})

test("memorialDisplayName: knownAs is used when memorialName is empty", () => {
  assert.equal(
    memorialDisplayName({
      knownAs: "Alex",
      memorialName: null,
      fallbackSiteName: "Remembering Alex",
      slug: "alex",
    }),
    "Alex",
  )
})

test("memorialDisplayName: memorialName still wins over knownAs (canonical heading)", () => {
  assert.equal(
    memorialDisplayName({
      knownAs: "Alex",
      memorialName: "Alex Ander Rutherford",
    }),
    "Alex Ander Rutherford",
  )
})

test("memorialFamiliarName: prefers knownAs", () => {
  assert.equal(
    memorialFamiliarName({
      knownAs: "Alex",
      memorialName: "Alexandra Rutherford",
      fallbackSiteName: "Remembering Alex",
      slug: "alex",
    }),
    "Alex",
  )
})

test("memorialFamiliarName: falls back to first token of memorialName", () => {
  assert.equal(
    memorialFamiliarName({
      knownAs: null,
      memorialName: "Alexandra   Beatrice Rutherford",
      fallbackSiteName: "Remembering Alexandra",
      slug: "alex",
    }),
    "Alexandra",
  )
})

test("memorialFamiliarName: falls through to memorialDisplayName chain", () => {
  assert.equal(
    memorialFamiliarName({
      knownAs: "",
      memorialName: "",
      fallbackSiteName: "Remembering Someone",
      slug: "alex",
    }),
    "Remembering Someone",
  )
  assert.equal(memorialFamiliarName({}), "Memorial")
})
