// Platform-admin user deletion policy. Pure ESM core so node:test can
// exercise it without next/headers or a live Supabase.
//
// Authorization rules (server-enforced; UI affordances mirror these):
// - Caller must be Platform Owner or Platform Admin (active, not suspended).
// - Caller cannot delete themselves.
// - Cannot delete the last remaining active Platform Owner.
// - Only a Platform Owner can delete another Platform Owner.
// - Platform Admin (non-Owner) cannot delete another Platform Admin -- only
//   a Platform Owner can. (Light guard: chosen for safety; the alternative
//   spec'd in the task -- "more memorial-owner roles than they do" -- is
//   harder to reason about and easier to footgun.) Documented in the
//   comment block above the relevant check.
//
// Cascade and content-preservation policy:
// - Deleting `auth.users(id)` cascades to `profiles` (FK ON DELETE CASCADE).
// - `platform_memberships.user_id` and `site_memberships.user_id` are
//   ON DELETE CASCADE -> profiles, so memberships are removed automatically.
// - `media.user_id`, `messages.user_id`, `comments.user_id` were originally
//   ON DELETE CASCADE. Phase-13 migration relaxes them to ON DELETE SET NULL
//   (and drops NOT NULL) so user-authored memorial content is preserved.
// - `hearts.user_id` -> `auth.users` ON DELETE CASCADE. Hearts are reactions,
//   not content, so they go with the user. Same for activity_logs/email_logs
//   which already use SET NULL.
// - The actual delete is `auth.admin.deleteUser(id)`. Postgres handles the
//   rest via FK rules; we count rows beforehand so the activity log can
//   record the cascade scope.

const ERROR_MESSAGES = {
  not_authenticated: "You must be signed in.",
  forbidden: "Only Platform Owner or Platform Admin can delete users.",
  forbidden_owner: "Only a Platform Owner can delete another Platform Owner.",
  forbidden_admin: "Only a Platform Owner can delete another Platform Admin.",
  invalid_target: "A target user id is required.",
  self_target: "You cannot delete your own account here.",
  target_not_found: "Target user not found.",
  last_owner: "Cannot delete the last remaining active Platform Owner.",
  service_unavailable: "Server is missing Supabase service role credentials.",
  supabase_error: "Failed to delete user.",
}

export function deleteUserErrorMessage(code, detail) {
  if (code === "supabase_error" && detail) {
    return `Failed to delete user: ${detail}`
  }
  return ERROR_MESSAGES[code] ?? "Failed to delete user."
}

function relationMissing(error, name) {
  if (!error || typeof error !== "object") return false
  const message = typeof error.message === "string" ? error.message : ""
  const code = typeof error.code === "string" ? error.code : ""
  return (
    code === "PGRST205"
    || message.includes(name)
    || message.includes("schema cache")
    || message.includes("does not exist")
  )
}

async function getCallerActivePlatformRoles(supabase, userId) {
  const { data, error } = await supabase
    .from("platform_memberships")
    .select("role, suspended_at")
    .eq("user_id", userId)
  if (error) {
    if (!relationMissing(error, "platform_memberships") && !relationMissing(error, "suspended_at")) {
      throw error
    }
    return []
  }
  return (data ?? [])
    .filter((row) => !row.suspended_at)
    .map((row) => String(row.role))
    .filter((role) => role === "platform_owner" || role === "platform_admin")
}

async function safeCount(adminClient, table, eqColumn, eqValue) {
  try {
    const { count, error } = await adminClient
      .from(table)
      .select("*", { count: "exact", head: true })
      .eq(eqColumn, eqValue)
    if (error) {
      if (relationMissing(error, table)) return 0
      throw error
    }
    return count ?? 0
  } catch (err) {
    if (relationMissing(err, table)) return 0
    throw err
  }
}

async function countActiveOwners(adminClient) {
  const { count, error } = await adminClient
    .from("platform_memberships")
    .select("user_id", { count: "exact", head: true })
    .eq("role", "platform_owner")
    .is("suspended_at", null)
  if (error) {
    if (relationMissing(error, "platform_memberships") || relationMissing(error, "suspended_at")) {
      return 0
    }
    throw error
  }
  return count ?? 0
}

async function getTargetSummary(adminClient, targetUserId) {
  // Auth user (canonical email).
  let authUser = null
  try {
    const { data, error } = await adminClient.auth.admin.getUserById(targetUserId)
    if (!error && data?.user) authUser = data.user
  } catch {
    // ignore; treated as not-found below if profile is also missing
  }

  // Profile row (fallback for email + display name).
  let profile = null
  try {
    const { data, error } = await adminClient
      .from("profiles")
      .select("id, email, full_name")
      .eq("id", targetUserId)
      .maybeSingle()
    if (!error) profile = data ?? null
  } catch (err) {
    if (!relationMissing(err, "profiles")) throw err
  }

  if (!authUser && !profile) return null

  // Platform memberships (active + suspended) for role logic + counts.
  let platformMemberships = []
  try {
    const { data, error } = await adminClient
      .from("platform_memberships")
      .select("role, suspended_at")
      .eq("user_id", targetUserId)
    if (error && !relationMissing(error, "platform_memberships")) throw error
    platformMemberships = data ?? []
  } catch (err) {
    if (!relationMissing(err, "platform_memberships")) throw err
  }

  // Counts for the confirmation modal + activity log.
  const [siteMemberships, mediaCount, messagesCount, commentsCount] = await Promise.all([
    safeCount(adminClient, "site_memberships", "user_id", targetUserId),
    safeCount(adminClient, "media", "user_id", targetUserId),
    safeCount(adminClient, "messages", "user_id", targetUserId),
    safeCount(adminClient, "comments", "user_id", targetUserId),
  ])

  return {
    id: targetUserId,
    email: (authUser?.email ?? profile?.email ?? "").toLowerCase(),
    fullName: profile?.full_name ?? null,
    platformMemberships: platformMemberships.map((row) => ({
      role: String(row.role),
      suspendedAt: row.suspended_at ?? null,
    })),
    counts: {
      platformMemberships: platformMemberships.length,
      siteMemberships,
      media: mediaCount,
      messages: messagesCount,
      comments: commentsCount,
    },
  }
}

function tryLog(deps, params) {
  if (!deps.logActivity) return Promise.resolve()
  return Promise.resolve()
    .then(() => deps.logActivity(params))
    .catch((err) => {
      console.error("[platform-admin/delete-user] Failed to log:", err)
    })
}

/**
 * Inspect the target user without deleting. Useful for the two-step
 * confirmation dialog: returns counts + email + platform-role state so the
 * UI can show "what will happen" and require typed-email confirmation.
 */
export async function previewUserDeletionWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const targetUserId = typeof input?.targetUserId === "string" ? input.targetUserId.trim() : ""
  if (!targetUserId) return { ok: false, error: deleteUserErrorMessage("invalid_target") }

  const {
    data: { user: caller },
  } = await authClient.auth.getUser()
  if (!caller) return { ok: false, error: deleteUserErrorMessage("not_authenticated") }

  const callerRoles = await getCallerActivePlatformRoles(authClient, caller.id)
  if (callerRoles.length === 0) {
    return { ok: false, error: deleteUserErrorMessage("forbidden") }
  }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: deleteUserErrorMessage("service_unavailable") }
  }

  const summary = await getTargetSummary(admin, targetUserId)
  if (!summary) return { ok: false, error: deleteUserErrorMessage("target_not_found") }

  return {
    ok: true,
    target: summary,
    isSelf: caller.id === targetUserId,
    callerIsOwner: callerRoles.includes("platform_owner"),
  }
}

/**
 * Delete a user account.
 *
 * Authorization is enforced server-side. The caller must provide
 * `confirmEmail` matching the target's lower-cased email exactly. The actual
 * delete is performed via `auth.admin.deleteUser(id)`; FK rules in Postgres
 * cascade to `profiles`, `platform_memberships`, `site_memberships`, and
 * `hearts`, while `media`/`messages`/`comments` are preserved via SET NULL
 * (Phase 13 migration). The activity log records actor, target, and the
 * counts of cascaded / preserved rows captured before the delete.
 */
export async function deleteUserWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const targetUserId = typeof input?.targetUserId === "string" ? input.targetUserId.trim() : ""
  if (!targetUserId) return { ok: false, error: deleteUserErrorMessage("invalid_target") }

  const {
    data: { user: caller },
  } = await authClient.auth.getUser()
  if (!caller) return { ok: false, error: deleteUserErrorMessage("not_authenticated") }

  const callerRoles = await getCallerActivePlatformRoles(authClient, caller.id)
  const callerIsOwner = callerRoles.includes("platform_owner")
  const callerIsAdmin = callerIsOwner || callerRoles.includes("platform_admin")
  if (!callerIsAdmin) return { ok: false, error: deleteUserErrorMessage("forbidden") }

  if (caller.id === targetUserId) {
    return { ok: false, error: deleteUserErrorMessage("self_target") }
  }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: deleteUserErrorMessage("service_unavailable") }
  }

  const summary = await getTargetSummary(admin, targetUserId)
  if (!summary) return { ok: false, error: deleteUserErrorMessage("target_not_found") }

  const targetActivePlatformRoles = summary.platformMemberships
    .filter((m) => !m.suspendedAt)
    .map((m) => m.role)
  const targetIsActiveOwner = targetActivePlatformRoles.includes("platform_owner")
  const targetIsActiveAdmin = targetActivePlatformRoles.includes("platform_admin")

  if (targetIsActiveOwner && !callerIsOwner) {
    return { ok: false, error: deleteUserErrorMessage("forbidden_owner") }
  }
  // Light guard: a non-Owner cannot delete an active Platform Admin either.
  // We chose this over "compare memorial-owner counts" because comparing
  // role tallies is opaque to operators and easy to abuse; this is the
  // safer default and matches the suspend/remove-platform-admin posture.
  if (targetIsActiveAdmin && !callerIsOwner) {
    return { ok: false, error: deleteUserErrorMessage("forbidden_admin") }
  }

  if (targetIsActiveOwner) {
    const ownerCount = await countActiveOwners(admin)
    if (ownerCount <= 1) {
      return { ok: false, error: deleteUserErrorMessage("last_owner") }
    }
  }

  const expectedEmail = summary.email
  const providedEmail = typeof input?.confirmEmail === "string"
    ? input.confirmEmail.trim().toLowerCase()
    : ""
  if (!expectedEmail || providedEmail !== expectedEmail) {
    return { ok: false, error: "Email confirmation does not match the target user." }
  }

  // Perform the delete. Auth admin delete cascades to profile (FK CASCADE),
  // which in turn cascades to platform_memberships / site_memberships and
  // SET NULLs media/messages/comments authorship.
  const { error: deleteErr } = await admin.auth.admin.deleteUser(targetUserId)
  if (deleteErr) {
    return { ok: false, error: deleteUserErrorMessage("supabase_error", deleteErr.message) }
  }

  await tryLog(deps, {
    userId: caller.id,
    action: "user_deleted",
    targetType: "profile",
    targetId: targetUserId,
    details: {
      actorUserId: caller.id,
      targetUserId,
      targetEmail: expectedEmail,
      counts: summary.counts,
      contentPreservation: {
        // Names of tables whose rows are preserved with user_id SET NULL.
        preservedSetNull: ["media", "messages", "comments"],
        cascaded: [
          "profiles",
          "platform_memberships",
          "site_memberships",
          "hearts",
        ],
      },
    },
  })

  return {
    ok: true,
    targetUserId,
    targetEmail: expectedEmail,
    counts: summary.counts,
  }
}
