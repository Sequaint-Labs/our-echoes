import test from "node:test"
import assert from "node:assert/strict"

import {
  DELETED_USER_DISPLAY_NAME,
  getAuthorDisplayName,
  isDeletedAuthor,
} from "../lib/users/display-name.mjs"

test("getAuthorDisplayName: returns 'Deleted user' for null profile", () => {
  assert.equal(getAuthorDisplayName(null), DELETED_USER_DISPLAY_NAME)
  assert.equal(getAuthorDisplayName(undefined), DELETED_USER_DISPLAY_NAME)
})

test("getAuthorDisplayName: returns 'Deleted user' for empty/whitespace fields", () => {
  assert.equal(getAuthorDisplayName({}), DELETED_USER_DISPLAY_NAME)
  assert.equal(
    getAuthorDisplayName({ full_name: "", email: "" }),
    DELETED_USER_DISPLAY_NAME,
  )
  assert.equal(
    getAuthorDisplayName({ full_name: "   ", email: null }),
    DELETED_USER_DISPLAY_NAME,
  )
  assert.equal(
    getAuthorDisplayName({ full_name: null, email: null }),
    DELETED_USER_DISPLAY_NAME,
  )
})

test("getAuthorDisplayName: prefers trimmed full_name", () => {
  assert.equal(
    getAuthorDisplayName({ full_name: "  Ada Lovelace  ", email: "ada@example.com" }),
    "Ada Lovelace",
  )
})

test("getAuthorDisplayName: falls back to email when full_name missing", () => {
  assert.equal(
    getAuthorDisplayName({ full_name: null, email: "ada@example.com" }),
    "ada@example.com",
  )
  assert.equal(
    getAuthorDisplayName({ full_name: "  ", email: "ada@example.com" }),
    "ada@example.com",
  )
})

test("isDeletedAuthor: true for null/undefined and empty profiles", () => {
  assert.equal(isDeletedAuthor(null), true)
  assert.equal(isDeletedAuthor(undefined), true)
  assert.equal(isDeletedAuthor({}), true)
  assert.equal(isDeletedAuthor({ full_name: null, email: null }), true)
  assert.equal(isDeletedAuthor({ full_name: "  ", email: "" }), true)
})

test("isDeletedAuthor: false for any usable identifier", () => {
  assert.equal(isDeletedAuthor({ full_name: "Ada", email: null }), false)
  assert.equal(isDeletedAuthor({ full_name: null, email: "ada@example.com" }), false)
})
