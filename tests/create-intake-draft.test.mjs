import assert from "node:assert/strict"
import test from "node:test"
import {
  buildCreateMemorialDraftPath,
  parseCreateMemorialDraftFromSearchParams,
} from "../lib/create-flow/intake-draft.ts"

test("parseCreateMemorialDraftFromSearchParams normalizes fields", () => {
  const draft = parseCreateMemorialDraftFromSearchParams({
    personName: "  Ada Lovelace ",
    knownAs: "  Ada ",
    pronouns: " she/her ",
    birthDate: "1815-12-10",
    deathDate: undefined,
  })

  assert.deepEqual(draft, {
    personName: "Ada Lovelace",
    knownAs: "Ada",
    pronouns: "she/her",
    birthDate: "1815-12-10",
    deathDate: "",
  })
})

test("buildCreateMemorialDraftPath emits encoded create path", () => {
  const path = buildCreateMemorialDraftPath({
    personName: "Ada Lovelace",
    knownAs: "",
    pronouns: "",
    birthDate: "1815-12-10",
    deathDate: "1852-11-27",
  })

  assert.equal(
    path,
    "/create?personName=Ada+Lovelace&birthDate=1815-12-10&deathDate=1852-11-27",
  )
})

test("buildCreateMemorialDraftPath round-trips knownAs", () => {
  const draft = {
    personName: "Alex Ander Rutherford",
    knownAs: "Alex",
    pronouns: "he/him",
    birthDate: "",
    deathDate: "",
  }
  const path = buildCreateMemorialDraftPath(draft)
  const url = new URL(path, "http://localhost")
  const parsed = parseCreateMemorialDraftFromSearchParams(
    Object.fromEntries(url.searchParams.entries()),
  )
  assert.deepEqual(parsed, draft)
})
