/**
 * @typedef {"migrate" | "rollback" | "pin_update"} LayoutMigrationActionType
 */

/**
 * @typedef {{
 *  currentVersionId: string | null
 *  previousVersionId: string | null
 *  pinned: boolean
 *  migratedAt: string | null
 *  migratedBy: string | null
 * }} LayoutAssignmentSnapshot
 */

/**
 * @typedef {{
 *  current_version_id: string
 *  previous_version_id: string | null
 *  pinned: boolean
 *  migrated_at: string | null
 *  migrated_by: string | null
 *  updated_at: string
 * }} LayoutAssignmentUpdateRow
 */

/**
 * @typedef {{
 *  actionType: LayoutMigrationActionType
 *  fromVersionId: string | null
 *  toVersionId: string | null
 *  assignment: LayoutAssignmentUpdateRow
 * }} LayoutMigrationUpdateResult
 */

/**
 * @param {{ canManagePlatform: boolean, canManageMemorial: boolean }} input
 * @returns {boolean}
 */
export function canManageLayoutVersion(input) {
  return Boolean(input.canManagePlatform || input.canManageMemorial)
}

/**
 * @param {{
 *   current: LayoutAssignmentSnapshot
 *   selectedVersionId: string
 *   pinned: boolean
 *   userId: string
 *   nowIso: string
 * }} input
 * @returns {LayoutMigrationUpdateResult}
 */
export function buildLayoutMigrationUpdate(input) {
  const { current, selectedVersionId, pinned, userId, nowIso } = input
  const currentVersionId = current.currentVersionId
  const changedVersion = currentVersionId !== selectedVersionId

  if (changedVersion) {
    return {
      actionType: "migrate",
      fromVersionId: currentVersionId,
      toVersionId: selectedVersionId,
      assignment: {
        current_version_id: selectedVersionId,
        previous_version_id: currentVersionId,
        pinned,
        migrated_at: nowIso,
        migrated_by: userId,
        updated_at: nowIso,
      },
    }
  }

  return {
    actionType: "pin_update",
    fromVersionId: currentVersionId,
    toVersionId: selectedVersionId,
    assignment: {
      current_version_id: selectedVersionId,
      previous_version_id: current.previousVersionId,
      pinned,
      migrated_at: current.migratedAt,
      migrated_by: current.migratedBy,
      updated_at: nowIso,
    },
  }
}

/**
 * @param {{
 *   current: LayoutAssignmentSnapshot
 *   userId: string
 *   nowIso: string
 * }} input
 * @returns {LayoutMigrationUpdateResult | null}
 */
export function buildLayoutRollbackUpdate(input) {
  const { current, userId, nowIso } = input
  if (!current.previousVersionId || !current.currentVersionId) {
    return null
  }

  return {
    actionType: "rollback",
    fromVersionId: current.currentVersionId,
    toVersionId: current.previousVersionId,
    assignment: {
      current_version_id: current.previousVersionId,
      previous_version_id: null,
      pinned: true,
      migrated_at: nowIso,
      migrated_by: userId,
      updated_at: nowIso,
    },
  }
}
