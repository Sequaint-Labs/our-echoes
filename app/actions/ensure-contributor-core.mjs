// Pure ESM core for `ensureContributorMembership` so node:test can verify
// session binding, suspension checks, site availability checks, and idempotency.

function isMissingRelationOrColumn(error) {
  if (!error || typeof error !== "object") return false
  const code = typeof error.code === "string" ? error.code : ""
  const message = typeof error.message === "string" ? error.message : ""
  return (
    code === "PGRST205" ||
    code === "42P01" ||
    code === "42703" ||
    message.includes("schema cache") ||
    message.includes("does not exist")
  )
}

export async function ensureContributorMembershipWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const requestedUserId = typeof input?.userId === "string" ? input.userId.trim() : ""
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""

  if (!requestedUserId || !siteId) {
    return { ok: false, error: "Valid user and memorial site context are required." }
  }

  const { data: authData, error: authErr } = await authClient.auth.getUser()
  const user = authData?.user ?? null
  if (authErr || !user) {
    return { ok: false, error: "You must be signed in to contribute." }
  }

  if (user.id !== requestedUserId) {
    return { ok: false, error: "Authenticated user does not match contribution author." }
  }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: "Server is missing Supabase service role credentials." }
  }

  const { data: profile, error: profileErr } = await admin
    .from("profiles")
    .select("is_suspended")
    .eq("id", user.id)
    .maybeSingle()

  if (profileErr && !isMissingRelationOrColumn(profileErr)) {
    return { ok: false, error: "Unable to verify account status." }
  }
  if (profile?.is_suspended === true) {
    return { ok: false, error: "Your account is currently suspended." }
  }

  const { data: existing, error: existingErr } = await admin
    .from("site_memberships")
    .select("role, suspended_at")
    .eq("site_id", siteId)
    .eq("user_id", user.id)
    .maybeSingle()

  if (existingErr && !isMissingRelationOrColumn(existingErr)) {
    return { ok: false, error: "Unable to verify memorial membership." }
  }

  if (existing) {
    if (existing.suspended_at) {
      return { ok: false, error: "Your access to contribute on this memorial is suspended." }
    }
    return { ok: true, created: false }
  }

  const { data: site, error: siteErr } = await admin
    .from("sites")
    .select("id, is_active, suspended_at, deleted_at, published_at")
    .eq("id", siteId)
    .maybeSingle()

  if (siteErr && !isMissingRelationOrColumn(siteErr)) {
    return { ok: false, error: "Unable to verify memorial site status." }
  }
  if (!siteErr && !site) {
    return { ok: false, error: "Memorial site not found." }
  }
  if (site) {
    if (site.deleted_at || site.suspended_at || site.is_active === false) {
      return { ok: false, error: "This memorial is not currently accepting contributions." }
    }
    if (!site.published_at) {
      const { data: platformRows } = await admin
        .from("platform_memberships")
        .select("role, suspended_at")
        .eq("user_id", user.id)
      const isPlatformManager = (platformRows ?? []).some(
        (pm) =>
          !pm.suspended_at &&
          (pm.role === "platform_owner" || pm.role === "platform_admin"),
      )
      if (!isPlatformManager) {
        return { ok: false, error: "This memorial is not published yet." }
      }
    }
  }

  const { error: insertErr } = await admin
    .from("site_memberships")
    .upsert(
      {
        site_id: siteId,
        user_id: user.id,
        role: "contributor",
      },
      { onConflict: "site_id,user_id", ignoreDuplicates: true },
    )

  if (insertErr && insertErr.code !== "23505" && !isMissingRelationOrColumn(insertErr)) {
    return { ok: false, error: "Failed to register contributor membership." }
  }

  return { ok: true, created: true }
}
