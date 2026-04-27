"use server"

import { revalidatePath } from "next/cache"
import { hasPlatformManagementRole } from "@/lib/authz/memberships"
import {
  buildReactivationState,
  buildSuspensionState,
  isReactivationReasonCode,
  isSuspensionReasonCode,
} from "@/lib/moderation/suspension.mjs"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"

function clean(value: FormDataEntryValue | null): string {
  return String(value ?? "").trim()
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

async function getModerationContext() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const canModerateAccounts = await hasPlatformManagementRole(supabase, user.id)
  if (!canModerateAccounts) return null

  try {
    const admin = createAdminClient()
    return { actorId: user.id, admin }
  } catch {
    return null
  }
}

export async function suspendAccountAction(formData: FormData): Promise<void> {
  const targetUserId = clean(formData.get("targetUserId"))
  const reasonCode = clean(formData.get("reasonCode"))
  const reasonNote = clean(formData.get("reasonNote"))

  if (!targetUserId || !isSuspensionReasonCode(reasonCode)) return

  const context = await getModerationContext()
  if (!context) return
  if (context.actorId === targetUserId) return

  const timestamp = new Date().toISOString()

  const suspensionState = buildSuspensionState({
    timestamp,
    reasonCode,
    reasonNote,
    actorId: context.actorId,
  })

  const { error: profileError } = await context.admin
    .from("profiles")
    .update(suspensionState)
    .eq("id", targetUserId)

  if (profileError) {
    if (!isSchemaMissingError(profileError)) {
      console.error("Failed to suspend account:", profileError)
    }
    return
  }

  const { error: actionError } = await context.admin
    .from("user_moderation_actions")
    .insert({
      target_user_id: targetUserId,
      action_type: "suspend",
      reason_code: reasonCode,
      reason_note: reasonNote || null,
      acted_by: context.actorId,
      acted_at: timestamp,
    })

  if (actionError && !isSchemaMissingError(actionError)) {
    console.error("Failed to write moderation action:", actionError)
  }

  revalidatePath("/platform-admin/moderation/accounts")
  revalidatePath("/platform-admin/users")
}

export async function reactivateAccountAction(formData: FormData): Promise<void> {
  const targetUserId = clean(formData.get("targetUserId"))
  const reasonCode = clean(formData.get("reasonCode"))
  const reasonNote = clean(formData.get("reasonNote"))

  if (!targetUserId || !isReactivationReasonCode(reasonCode)) return

  const context = await getModerationContext()
  if (!context) return

  const timestamp = new Date().toISOString()

  const { error: profileError } = await context.admin
    .from("profiles")
    .update(buildReactivationState({ timestamp }))
    .eq("id", targetUserId)

  if (profileError) {
    if (!isSchemaMissingError(profileError)) {
      console.error("Failed to reactivate account:", profileError)
    }
    return
  }

  const { error: actionError } = await context.admin
    .from("user_moderation_actions")
    .insert({
      target_user_id: targetUserId,
      action_type: "reactivate",
      reason_code: reasonCode,
      reason_note: reasonNote || null,
      acted_by: context.actorId,
      acted_at: timestamp,
    })

  if (actionError && !isSchemaMissingError(actionError)) {
    console.error("Failed to write moderation action:", actionError)
  }

  revalidatePath("/platform-admin/moderation/accounts")
  revalidatePath("/platform-admin/users")
}
