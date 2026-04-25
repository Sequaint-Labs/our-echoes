"use server"

import { revalidatePath } from "next/cache"
import { hasMemorialManagementRole, hasPlatformManagementRole } from "@/lib/authz/memberships"
import {
  buildLayoutMigrationUpdate,
  buildLayoutRollbackUpdate,
  canManageLayoutVersion,
} from "@/lib/layouts/migration-state.mjs"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"

export type LayoutVersionState = {
  status: "idle" | "error" | "success"
  message: string | null
}

export const INITIAL_LAYOUT_VERSION_STATE: LayoutVersionState = {
  status: "idle",
  message: null,
}

function parseBoolean(value: FormDataEntryValue | null): boolean {
  return String(value ?? "").toLowerCase() === "true"
}

function isSchemaMissingError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false
  const message = "message" in error && typeof error.message === "string" ? error.message : ""
  const code = "code" in error && typeof error.code === "string" ? error.code : ""
  return (
    code === "PGRST205"
    || message.includes("relation")
    || message.includes("schema cache")
    || message.includes("does not exist")
  )
}

async function resolveLayoutPermissions(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, siteId: string) {
  const [canManagePlatform, canManageMemorial] = await Promise.all([
    hasPlatformManagementRole(supabase, userId),
    hasMemorialManagementRole(supabase, userId, siteId),
  ])
  return {
    canManagePlatform,
    canManageMemorial,
    canManage: canManageLayoutVersion({ canManagePlatform, canManageMemorial }),
  }
}

export async function updateSiteLayoutVersionAction(
  _prev: LayoutVersionState,
  formData: FormData,
): Promise<LayoutVersionState> {
  const siteId = String(formData.get("siteId") ?? "")
  const siteSlug = String(formData.get("siteSlug") ?? "")
  const versionKey = String(formData.get("versionKey") ?? "")
  const pinned = parseBoolean(formData.get("pinned"))

  if (!siteId || !versionKey) {
    return { status: "error", message: "Site and layout version are required." }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { status: "error", message: "Please sign in to update layout version." }
  }

  const permissions = await resolveLayoutPermissions(supabase, user.id, siteId)
  if (!permissions.canManage) {
    return { status: "error", message: "You do not have permission to update layout version." }
  }

  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
  } catch {
    return { status: "error", message: "Service-role credentials are not configured." }
  }

  try {
    let targetVersionQuery = admin
      .from("layout_version_catalog")
      .select("id, key")
      .eq("key", versionKey)
    if (!permissions.canManagePlatform) {
      targetVersionQuery = targetVersionQuery.eq("is_published", true)
    }
    const { data: targetVersion, error: targetVersionError } = await targetVersionQuery.maybeSingle()
    if (targetVersionError) {
      if (isSchemaMissingError(targetVersionError)) {
        return {
          status: "error",
          message: "Layout version tables are unavailable. Apply Phase 5 migration first.",
        }
      }
      throw targetVersionError
    }
    if (!targetVersion?.id) {
      return {
        status: "error",
        message: "Selected layout version is not available.",
      }
    }

    const { data: currentAssignment, error: currentAssignmentError } = await admin
      .from("site_layout_version_assignments")
      .select("current_version_id, previous_version_id, pinned, migrated_at, migrated_by")
      .eq("site_id", siteId)
      .maybeSingle()
    if (currentAssignmentError) {
      if (isSchemaMissingError(currentAssignmentError)) {
        return {
          status: "error",
          message: "Layout assignment table is unavailable. Apply Phase 5 migration first.",
        }
      }
      throw currentAssignmentError
    }

    const nowIso = new Date().toISOString()
    const updateResult = buildLayoutMigrationUpdate({
      current: {
        currentVersionId: currentAssignment?.current_version_id ?? null,
        previousVersionId: currentAssignment?.previous_version_id ?? null,
        pinned: Boolean(currentAssignment?.pinned),
        migratedAt: currentAssignment?.migrated_at ?? null,
        migratedBy: currentAssignment?.migrated_by ?? null,
      },
      selectedVersionId: targetVersion.id,
      pinned,
      userId: user.id,
      nowIso,
    })

    const { error: assignmentUpsertError } = await admin
      .from("site_layout_version_assignments")
      .upsert(
        {
          site_id: siteId,
          ...updateResult.assignment,
        },
        { onConflict: "site_id" },
      )
    if (assignmentUpsertError) throw assignmentUpsertError

    const { error: auditError } = await admin
      .from("layout_version_migrations")
      .insert({
        site_id: siteId,
        from_version_id: updateResult.fromVersionId,
        to_version_id: updateResult.toVersionId,
        action_type: updateResult.actionType,
        performed_by: user.id,
      })
    if (auditError && !isSchemaMissingError(auditError)) {
      throw auditError
    }

    const siteQuery = siteSlug ? `?site=${encodeURIComponent(siteSlug)}` : ""
    revalidatePath(`/admin/site-setup${siteQuery}`)
    revalidatePath(`/admin${siteQuery}`)
    revalidatePath("/")
    revalidatePath(`/our-story${siteQuery}`)

    return {
      status: "success",
      message: updateResult.actionType === "pin_update"
        ? "Layout pinning updated."
        : "Layout version migration saved.",
    }
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Failed to update layout version.",
    }
  }
}

export async function rollbackSiteLayoutVersionAction(
  _prev: LayoutVersionState,
  formData: FormData,
): Promise<LayoutVersionState> {
  const siteId = String(formData.get("siteId") ?? "")
  const siteSlug = String(formData.get("siteSlug") ?? "")
  if (!siteId) {
    return { status: "error", message: "Site context is required." }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return { status: "error", message: "Please sign in to rollback layout version." }
  }

  const permissions = await resolveLayoutPermissions(supabase, user.id, siteId)
  if (!permissions.canManage) {
    return { status: "error", message: "You do not have permission to rollback layout version." }
  }

  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
  } catch {
    return { status: "error", message: "Service-role credentials are not configured." }
  }

  try {
    const { data: currentAssignment, error: currentAssignmentError } = await admin
      .from("site_layout_version_assignments")
      .select("current_version_id, previous_version_id, pinned, migrated_at, migrated_by")
      .eq("site_id", siteId)
      .maybeSingle()
    if (currentAssignmentError) {
      if (isSchemaMissingError(currentAssignmentError)) {
        return {
          status: "error",
          message: "Layout assignment table is unavailable. Apply Phase 5 migration first.",
        }
      }
      throw currentAssignmentError
    }

    const rollbackResult = buildLayoutRollbackUpdate({
      current: {
        currentVersionId: currentAssignment?.current_version_id ?? null,
        previousVersionId: currentAssignment?.previous_version_id ?? null,
        pinned: Boolean(currentAssignment?.pinned),
        migratedAt: currentAssignment?.migrated_at ?? null,
        migratedBy: currentAssignment?.migrated_by ?? null,
      },
      userId: user.id,
      nowIso: new Date().toISOString(),
    })

    if (!rollbackResult) {
      return {
        status: "error",
        message: "No previous layout version is available for rollback.",
      }
    }

    const { error: rollbackError } = await admin
      .from("site_layout_version_assignments")
      .upsert(
        {
          site_id: siteId,
          ...rollbackResult.assignment,
        },
        { onConflict: "site_id" },
      )
    if (rollbackError) throw rollbackError

    const { error: auditError } = await admin
      .from("layout_version_migrations")
      .insert({
        site_id: siteId,
        from_version_id: rollbackResult.fromVersionId,
        to_version_id: rollbackResult.toVersionId,
        action_type: rollbackResult.actionType,
        performed_by: user.id,
      })
    if (auditError && !isSchemaMissingError(auditError)) {
      throw auditError
    }

    const siteQuery = siteSlug ? `?site=${encodeURIComponent(siteSlug)}` : ""
    revalidatePath(`/admin/site-setup${siteQuery}`)
    revalidatePath(`/admin${siteQuery}`)
    revalidatePath("/")
    revalidatePath(`/our-story${siteQuery}`)

    return {
      status: "success",
      message: "Layout version rollback completed.",
    }
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Failed to rollback layout version.",
    }
  }
}
