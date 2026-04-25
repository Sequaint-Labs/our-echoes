import test from "node:test"
import assert from "node:assert/strict"
import {
  buildLayoutMigrationUpdate,
  buildLayoutRollbackUpdate,
  canManageLayoutVersion,
} from "../lib/layouts/migration-state.mjs"

test("canManageLayoutVersion allows platform and memorial managers", () => {
  assert.equal(
    canManageLayoutVersion({ canManagePlatform: true, canManageMemorial: false }),
    true,
  )
  assert.equal(
    canManageLayoutVersion({ canManagePlatform: false, canManageMemorial: true }),
    true,
  )
  assert.equal(
    canManageLayoutVersion({ canManagePlatform: false, canManageMemorial: false }),
    false,
  )
})

test("buildLayoutMigrationUpdate records migrate action when version changes", () => {
  const result = buildLayoutMigrationUpdate({
    current: {
      currentVersionId: "legacy-v1-id",
      previousVersionId: null,
      pinned: true,
      migratedAt: null,
      migratedBy: null,
    },
    selectedVersionId: "memorial-v2-id",
    pinned: false,
    userId: "user-1",
    nowIso: "2026-04-26T00:00:00.000Z",
  })

  assert.equal(result.actionType, "migrate")
  assert.equal(result.fromVersionId, "legacy-v1-id")
  assert.equal(result.toVersionId, "memorial-v2-id")
  assert.deepEqual(result.assignment, {
    current_version_id: "memorial-v2-id",
    previous_version_id: "legacy-v1-id",
    pinned: false,
    migrated_at: "2026-04-26T00:00:00.000Z",
    migrated_by: "user-1",
    updated_at: "2026-04-26T00:00:00.000Z",
  })
})

test("buildLayoutMigrationUpdate records pin_update without version change", () => {
  const result = buildLayoutMigrationUpdate({
    current: {
      currentVersionId: "legacy-v1-id",
      previousVersionId: "legacy-v0-id",
      pinned: true,
      migratedAt: "2026-04-25T00:00:00.000Z",
      migratedBy: "user-0",
    },
    selectedVersionId: "legacy-v1-id",
    pinned: false,
    userId: "user-1",
    nowIso: "2026-04-26T00:00:00.000Z",
  })

  assert.equal(result.actionType, "pin_update")
  assert.equal(result.fromVersionId, "legacy-v1-id")
  assert.equal(result.toVersionId, "legacy-v1-id")
  assert.deepEqual(result.assignment, {
    current_version_id: "legacy-v1-id",
    previous_version_id: "legacy-v0-id",
    pinned: false,
    migrated_at: "2026-04-25T00:00:00.000Z",
    migrated_by: "user-0",
    updated_at: "2026-04-26T00:00:00.000Z",
  })
})

test("buildLayoutRollbackUpdate swaps to previous version when available", () => {
  const result = buildLayoutRollbackUpdate({
    current: {
      currentVersionId: "memorial-v2-id",
      previousVersionId: "legacy-v1-id",
      pinned: false,
      migratedAt: "2026-04-25T00:00:00.000Z",
      migratedBy: "user-0",
    },
    userId: "user-1",
    nowIso: "2026-04-26T00:00:00.000Z",
  })

  assert.ok(result)
  assert.equal(result.actionType, "rollback")
  assert.equal(result.fromVersionId, "memorial-v2-id")
  assert.equal(result.toVersionId, "legacy-v1-id")
  assert.deepEqual(result.assignment, {
    current_version_id: "legacy-v1-id",
    previous_version_id: null,
    pinned: true,
    migrated_at: "2026-04-26T00:00:00.000Z",
    migrated_by: "user-1",
    updated_at: "2026-04-26T00:00:00.000Z",
  })
})

test("buildLayoutRollbackUpdate returns null when no rollback target exists", () => {
  const result = buildLayoutRollbackUpdate({
    current: {
      currentVersionId: "legacy-v1-id",
      previousVersionId: null,
      pinned: true,
      migratedAt: null,
      migratedBy: null,
    },
    userId: "user-1",
    nowIso: "2026-04-26T00:00:00.000Z",
  })

  assert.equal(result, null)
})
