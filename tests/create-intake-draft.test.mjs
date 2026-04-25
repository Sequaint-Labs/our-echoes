import assert from "node:assert/strict"
import test from "node:test"
import {
  buildCreateMemorialDraftPath,
  parseCreateMemorialDraftFromSearchParams,
} from "../lib/create-flow/intake-draft.ts"

test("parseCreateMemorialDraftFromSearchParams normalizes fields", () => {
  const draft = parseCreateMemorialDraftFromSearchParams({
    personName: "  Ada Lovelace ",
    relation: [" daughter "],
    pronouns: " she/her ",
    birthDate: "1815-12-10",
    deathDate: undefined,
  })

  assert.deepEqual(draft, {
    personName: "Ada Lovelace",
    relation: "daughter",
    pronouns: "she/her",
    birthDate: "1815-12-10",
    deathDate: "",
  })
})

test("buildCreateMemorialDraftPath emits encoded create path", () => {
  const path = buildCreateMemorialDraftPath({
    personName: "Ada Lovelace",
    relation: "mother",
    pronouns: "",
    birthDate: "1815-12-10",
    deathDate: "1852-11-27",
  })

  assert.equal(
    path,
    "/create?personName=Ada+Lovelace&relation=mother&birthDate=1815-12-10&deathDate=1852-11-27",
  )
})
