"use server"

import { revalidatePath } from "next/cache"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { logActivity } from "@/lib/activity-log"
import { setUserPasswordWithDeps } from "./set-user-password.mjs"
import {
  addPlatformAdminWithDeps,
  reinstatePlatformAdminWithDeps,
  removePlatformAdminWithDeps,
  suspendPlatformAdminWithDeps,
} from "./platform-admin-lifecycle.mjs"
import { deleteUserWithDeps, previewUserDeletionWithDeps } from "./delete-user.mjs"
import { updatePlatformUserNameWithDeps } from "./update-user-name.mjs"

// `/platform-admin/users` was unified into `/platform-admin/admins`. Server
// actions still live here to avoid moving every test, but they revalidate
// both paths so either page sees fresh data.
function revalidateBoth() {
  revalidatePath("/platform-admin/users")
  revalidatePath("/platform-admin/admins")
}

export type SetUserPasswordResult =
  | { ok: true }
  | { ok: false; error: string }

export type LifecycleResult =
  | { ok: true; targetUserId?: string; createdTempPassword?: string | null; alreadySuspended?: boolean; alreadyActive?: boolean }
  | { ok: false; error: string }

function buildDeps() {
  return {
    adminClientFactory: () => createAdminClient(),
    logActivity: (params: Parameters<typeof logActivity>[0]) => logActivity(params),
  }
}

/**
 * Platform-admin-only Server Action: set/reset the login password of any user.
 *
 * Authorization is enforced server-side via
 * {@link hasPlatformManagementRole}; client-supplied roles are never trusted.
 * Plaintext passwords are never logged or persisted.
 */
export async function setUserPassword(
  targetUserId: string,
  newPassword: string,
): Promise<SetUserPasswordResult> {
  const supabase = await createClient()
  return setUserPasswordWithDeps(
    {
      authClient: supabase,
      ...buildDeps(),
    },
    targetUserId,
    newPassword,
  ) as Promise<SetUserPasswordResult>
}

export type AddPlatformAdminInput = {
  email?: string
  targetUserId?: string
  role?: "platform_owner" | "platform_admin"
}

export async function addPlatformAdmin(input: AddPlatformAdminInput): Promise<LifecycleResult> {
  const supabase = await createClient()
  const result = (await addPlatformAdminWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as LifecycleResult
  if (result.ok) revalidateBoth()
  return result
}

export async function suspendPlatformAdmin(targetUserId: string): Promise<LifecycleResult> {
  const supabase = await createClient()
  const result = (await suspendPlatformAdminWithDeps(
    { authClient: supabase, ...buildDeps() },
    { targetUserId },
  )) as LifecycleResult
  if (result.ok) revalidateBoth()
  return result
}

export async function reinstatePlatformAdmin(targetUserId: string): Promise<LifecycleResult> {
  const supabase = await createClient()
  const result = (await reinstatePlatformAdminWithDeps(
    { authClient: supabase, ...buildDeps() },
    { targetUserId },
  )) as LifecycleResult
  if (result.ok) revalidateBoth()
  return result
}

export type DeleteUserCounts = {
  platformMemberships: number
  siteMemberships: number
  media: number
  messages: number
  comments: number
}

export type PreviewUserDeletionResult =
  | {
      ok: true
      target: {
        id: string
        email: string
        fullName: string | null
        platformMemberships: { role: string; suspendedAt: string | null }[]
        counts: DeleteUserCounts
      }
      isSelf: boolean
      callerIsOwner: boolean
    }
  | { ok: false; error: string }

export type DeleteUserResult =
  | { ok: true; targetUserId: string; targetEmail: string; counts: DeleteUserCounts }
  | { ok: false; error: string }

export async function previewUserDeletion(targetUserId: string): Promise<PreviewUserDeletionResult> {
  const supabase = await createClient()
  return (await previewUserDeletionWithDeps(
    { authClient: supabase, ...buildDeps() },
    { targetUserId },
  )) as PreviewUserDeletionResult
}

export async function deleteUser(input: {
  targetUserId: string
  confirmEmail: string
}): Promise<DeleteUserResult> {
  const supabase = await createClient()
  const result = (await deleteUserWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as DeleteUserResult
  if (result.ok) revalidateBoth()
  return result
}

export type UpdatePlatformUserNameInput = {
  targetUserId: string
  fullName: string
}

export type UpdatePlatformUserNameResult =
  | { ok: true; targetUserId: string; fullName: string; unchanged?: boolean }
  | { ok: false; error: string }

export async function updatePlatformUserName(
  input: UpdatePlatformUserNameInput,
): Promise<UpdatePlatformUserNameResult> {
  const supabase = await createClient()
  const result = (await updatePlatformUserNameWithDeps(
    { authClient: supabase, ...buildDeps() },
    input,
  )) as UpdatePlatformUserNameResult
  if (result.ok) revalidateBoth()
  return result
}

export async function removePlatformAdmin(targetUserId: string): Promise<LifecycleResult> {
  const supabase = await createClient()
  const result = (await removePlatformAdminWithDeps(
    { authClient: supabase, ...buildDeps() },
    { targetUserId },
  )) as LifecycleResult
  if (result.ok) revalidateBoth()
  return result
}
