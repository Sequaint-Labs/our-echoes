// Memorial publish / unpublish state (Phase 15).
// Pure ESM core so node:test can exercise authorization + state transitions
// without next/headers or live Supabase.
//
// Authorization: caller must be a Memorial Admin of the target site, OR
// an active (not suspended) Platform Owner / Platform Admin.
//
// Activity log actions emitted: memorial_published, memorial_unpublished.
// Each carries `details: { previous_state, new_state }`.

const ERROR_MESSAGES = {
  not_authenticated: "You must be signed in.",
  forbidden: "You do not have permission to change publish state.",
  invalid_site: "A target site id is required.",
  invalid_state: "Desired state must be 'published' or 'unpublished'.",
  site_not_found: "Target memorial site was not found.",
  email_unverified:
    "Please verify your email address before publishing this memorial. We can send a verification link to your inbox.",
  service_unavailable: "Server is missing Supabase service role credentials.",
  supabase_error: "Failed to update publish state.",
  dispute_hold:
    "This memorial is currently under a Platform Admin dispute hold. Unpublishing is temporarily frozen so approved memories remain online during review.",
}

export function isUserEmailVerifiedForPublish(user) {
  if (!user || typeof user !== "object") return false
  const appMeta = user.app_metadata
  if (
    appMeta &&
    appMeta.signup_method === "instant" &&
    appMeta.email_verified_by_link !== true
  ) {
    return false
  }
  if ("email_confirmed_at" in user && !user.email_confirmed_at) {
    return false
  }
  return true
}

export function publishStateErrorMessage(code, detail) {
  if (code === "supabase_error" && detail) {
    return `Failed to update publish state: ${detail}`
  }
  return ERROR_MESSAGES[code] ?? "Failed to update publish state."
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

async function getActivePlatformRoles(authClient, userId) {
  const { data, error } = await authClient
    .from("platform_memberships")
    .select("role, suspended_at")
    .eq("user_id", userId)
  if (error) {
    if (relationMissing(error, "platform_memberships") || relationMissing(error, "suspended_at")) {
      return []
    }
    throw error
  }
  return (data ?? [])
    .filter((row) => !row.suspended_at)
    .map((row) => String(row.role))
    .filter((r) => r === "platform_owner" || r === "platform_admin")
}

async function getSiteRoles(authClient, siteId, userId) {
  const { data, error } = await authClient
    .from("site_memberships")
    .select("role")
    .eq("user_id", userId)
    .eq("site_id", siteId)
  if (error) {
    if (relationMissing(error, "site_memberships")) return []
    throw error
  }
  return (data ?? []).map((r) => {
    const role = String(r.role)
    return role === "memorial_owner" ? "memorial_admin" : role
  })
}

function tryLog(deps, params) {
  if (!deps.logActivity) return Promise.resolve()
  return Promise.resolve()
    .then(() => deps.logActivity(params))
    .catch((err) => {
      console.error("[admin/site-setup/publish-state] log failed:", err)
    })
}

/**
 * @param {{
 *   authClient: any,
 *   adminClientFactory: () => any,
 *   logActivity?: (params: any) => any,
 * }} deps
 * @param {{ siteId: string, desiredState: 'published' | 'unpublished' }} input
 */
export async function setPublishStateWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  if (!siteId) return { ok: false, error: publishStateErrorMessage("invalid_site") }

  const desiredState = input?.desiredState
  if (desiredState !== "published" && desiredState !== "unpublished") {
    return { ok: false, error: publishStateErrorMessage("invalid_state") }
  }

  const { data: userData } = await authClient.auth.getUser()
  const user = userData?.user ?? null
  if (!user) return { ok: false, error: publishStateErrorMessage("not_authenticated") }

  const platformRoles = await getActivePlatformRoles(authClient, user.id)
  const isPlatformAdmin = platformRoles.length > 0
  const siteRoles = isPlatformAdmin ? [] : await getSiteRoles(authClient, siteId, user.id)
  const isMemorialAdmin = siteRoles.includes("memorial_admin")
  if (!isPlatformAdmin && !isMemorialAdmin) {
    return { ok: false, error: publishStateErrorMessage("forbidden") }
  }

  if (desiredState === "published" && !isPlatformAdmin && !isUserEmailVerifiedForPublish(user)) {
    return {
      ok: false,
      code: "email_unverified",
      error: publishStateErrorMessage("email_unverified"),
    }
  }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: publishStateErrorMessage("service_unavailable") }
  }

  const { data: siteRow, error: readErr } = await admin
    .from("sites")
    .select("id, slug, published_at, dispute_hold_at")
    .eq("id", siteId)
    .maybeSingle()
  if (readErr) {
    return { ok: false, error: publishStateErrorMessage("supabase_error", readErr.message) }
  }
  if (!siteRow) {
    return { ok: false, error: publishStateErrorMessage("site_not_found") }
  }

  if (!isPlatformAdmin && desiredState === "unpublished" && siteRow.dispute_hold_at) {
    return { ok: false, error: publishStateErrorMessage("dispute_hold") }
  }

  const previousState = siteRow.published_at ? "published" : "unpublished"
  if (previousState === desiredState) {
    return { ok: true, siteId, slug: siteRow.slug, previousState, newState: desiredState, changed: false }
  }

  const now = new Date().toISOString()
  const update = desiredState === "published"
    ? { published_at: now, updated_at: now }
    : { published_at: null, updated_at: now }

  const { error: updateErr } = await admin
    .from("sites")
    .update(update)
    .eq("id", siteId)
  if (updateErr) {
    return { ok: false, error: publishStateErrorMessage("supabase_error", updateErr.message) }
  }

  await tryLog(deps, {
    userId: user.id,
    action: desiredState === "published" ? "memorial_published" : "memorial_unpublished",
    targetType: "site",
    targetId: siteId,
    siteId,
    details: {
      previous_state: previousState,
      new_state: desiredState,
      slug: siteRow.slug,
    },
  })

  // Also log to site_activity_log for health tracking
  admin.from("site_activity_log").insert({
    site_id: siteId,
    actor_id: user.id,
    action_type: "site_published",
    metadata: { previous_state: previousState, new_state: desiredState },
  }).then(() => {}, () => {})

  return { ok: true, siteId, slug: siteRow.slug, previousState, newState: desiredState, changed: true }
}
