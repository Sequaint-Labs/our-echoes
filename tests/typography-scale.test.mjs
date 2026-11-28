import test from "node:test"
import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join, resolve } from "node:path"

const ROOT = resolve(import.meta.dirname, "..")

function walkTsFiles(dir) {
  const results = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    const st = statSync(full)
    if (st.isDirectory()) {
      results.push(...walkTsFiles(full))
    } else if (/\.(tsx?|jsx?)$/.test(entry)) {
      results.push(full)
    }
  }
  return results
}

test("globals.css locks in 112.5% (18px) + 12px floor typography variables and @theme font tokens", () => {
  const css = readFileSync(resolve(ROOT, "app/globals.css"), "utf8")
  for (const token of [
    "--oe-font-scale-mobile: 1.125;",
    "--oe-font-scale-desktop: 1.125;",
    "--oe-font-scale: var(--oe-font-scale-mobile);",
    "--oe-font-min: 0.75rem;",
    "--oe-heading-dampen: 1;",
    "--oe-heading-scale:",
    "@theme {",
    "--text-10:",
    "--text-11:",
    "--text-xs:",
    "--text-sm:",
    "--text-15:",
    "--text-base:",
    "--text-17:",
    "--text-hero-mobile:",
  ]) {
    assert.ok(css.includes(token), `globals.css must define ${token}`)
  }
  assert.doesNotMatch(css, /\.oe-tuner-range/)
})

test("no hardcoded pixel or rem arbitrary text-size utilities remain in app/ or components/", () => {
  const files = [...walkTsFiles(resolve(ROOT, "app")), ...walkTsFiles(resolve(ROOT, "components"))]
  const offenders = []
  const pattern = /\b(?:sm:|md:|lg:|xl:|2xl:)?text-\[[0-9.]+(?:px|rem)\]/g

  for (const file of files) {
    const content = readFileSync(file, "utf8")
    const matches = content.match(pattern)
    if (matches) {
      offenders.push(`${file.slice(ROOT.length + 1)}: ${matches.join(", ")}`)
    }
  }

  assert.deepEqual(offenders, [], `Found hardcoded font-size classes: ${offenders.join("; ")}`)
})

test("FontSizeTuner is removed from RootLayout while OS text-scale opt-in remains", () => {
  assert.equal(existsSync(resolve(ROOT, "components/dev/font-size-tuner.tsx")), false)
  const layout = readFileSync(resolve(ROOT, "app/layout.tsx"), "utf8")
  assert.doesNotMatch(layout, /FontSizeTuner/)
  assert.match(layout, /name="text-scale"\s+content="scale"/)
})
