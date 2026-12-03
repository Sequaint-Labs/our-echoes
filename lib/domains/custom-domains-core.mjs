import { randomBytes } from "node:crypto"
import {
  VERCEL_APEX_A_TARGET,
  VERCEL_CNAME_TARGET,
  computeDnsInstructions,
  customDomainErrorMessage,
  normalizeCustomHostname,
  splitApexAndSubdomain,
} from "./custom-domains-shared.mjs"

export {
  VERCEL_APEX_A_TARGET,
  VERCEL_CNAME_TARGET,
  computeDnsInstructions,
  customDomainErrorMessage,
  normalizeCustomHostname,
  splitApexAndSubdomain,
}

export function generateDomainVerificationToken() {
  return `oe-verify-${randomBytes(16).toString("hex")}`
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

async function getActiveSiteRoles(authClient, siteId, userId) {
  const { data, error } = await authClient
    .from("site_memberships")
    .select("role, suspended_at")
    .eq("user_id", userId)
    .eq("site_id", siteId)
  if (error) {
    if (relationMissing(error, "site_memberships")) return []
    throw error
  }
  return (data ?? [])
    .filter((row) => !row.suspended_at)
    .map((row) => {
      const role = String(row.role)
      return role === "memorial_owner" ? "memorial_admin" : role
    })
}

async function authorizeDomainCaller(authClient, siteId) {
  const { data: userData } = await authClient.auth.getUser()
  const user = userData?.user ?? null
  if (!user) {
    return { ok: false, error: customDomainErrorMessage("not_authenticated") }
  }

  const platformRoles = await getActivePlatformRoles(authClient, user.id)
  const isPlatformAdmin = platformRoles.length > 0
  const siteRoles = isPlatformAdmin ? [] : await getActiveSiteRoles(authClient, siteId, user.id)
  const isMemorialAdmin = siteRoles.includes("memorial_admin")

  if (!isPlatformAdmin && !isMemorialAdmin) {
    return { ok: false, error: customDomainErrorMessage("forbidden") }
  }

  return { ok: true, user }
}

async function safeLogActivity(deps, admin, params) {
  if (deps.logActivity) {
    try {
      await deps.logActivity(params)
    } catch (err) {
      console.error("[domains/custom-domains] logActivity failed:", err)
    }
  }
  try {
    const maybeQuery = admin?.from?.("site_activity_log")
    if (maybeQuery && typeof maybeQuery.insert === "function" && params.siteId) {
      Promise.resolve(
        maybeQuery.insert({
          site_id: params.siteId,
          actor_id: params.userId ?? null,
          action_type: "settings_updated",
          metadata: { change: params.action, ...(params.details ?? {}) },
        }),
      ).then(() => {}, () => {})
    }
  } catch {
    // Ignore when mock clients only stub domain tables.
  }
}

export async function addCustomDomainWithDeps(deps, input) {
  const {
    authClient,
    adminClientFactory,
    vercelAdapter,
    generateToken = generateDomainVerificationToken,
  } = deps

  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  if (!siteId) return { ok: false, error: customDomainErrorMessage("invalid_site") }

  const normalized = normalizeCustomHostname(input?.hostname)
  if (!normalized.ok) return { ok: false, error: normalized.error, code: normalized.code }
  const { hostname } = normalized

  const auth = await authorizeDomainCaller(authClient, siteId)
  if (!auth.ok) return auth

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: customDomainErrorMessage("service_unavailable") }
  }

  const { data: siteRow, error: siteErr } = await admin
    .from("sites")
    .select("id, slug, deleted_at")
    .eq("id", siteId)
    .maybeSingle()
  if (siteErr) {
    return { ok: false, error: customDomainErrorMessage("supabase_error", siteErr.message) }
  }
  if (!siteRow || siteRow.deleted_at) {
    return { ok: false, error: customDomainErrorMessage("site_not_found") }
  }

  const { data: existingDomain, error: existingErr } = await admin
    .from("site_domains")
    .select("id, site_id, hostname")
    .eq("hostname", hostname)
    .maybeSingle()
  if (existingErr) {
    return { ok: false, error: customDomainErrorMessage("supabase_error", existingErr.message) }
  }
  if (existingDomain) {
    const code = existingDomain.site_id === siteId ? "domain_already_added" : "domain_taken_other_site"
    return { ok: false, code, error: customDomainErrorMessage(code) }
  }

  const verificationToken = generateToken()
  const addVercelRes = await vercelAdapter.addProjectDomain({
    hostname,
    verificationToken,
  })
  if (!addVercelRes.ok) {
    return {
      ok: false,
      code: "vercel_error",
      error: customDomainErrorMessage("vercel_error", addVercelRes.error),
    }
  }

  let status = "pending_dns"
  let verifiedAt = null
  const now = new Date().toISOString()

  if (addVercelRes.verified) {
    const configRes = vercelAdapter.getDomainConfig
      ? await vercelAdapter.getDomainConfig({ hostname })
      : { ok: true, misconfigured: false }
    if (configRes.ok && configRes.misconfigured === false) {
      status = "active"
      verifiedAt = now
    } else {
      status = "verifying"
    }
  }

  const verificationRecords = computeDnsInstructions({
    hostname,
    verificationToken,
    vercelVerificationRecords: addVercelRes.verification ?? [],
  })

  const insertPayload = {
    site_id: siteId,
    hostname,
    is_primary: false,
    status,
    verification_token: verificationToken,
    verification_records: verificationRecords,
    error_message: null,
    verified_at: verifiedAt,
    last_checked_at: now,
    created_by: auth.user.id,
  }

  const { data: created, error: insertErr } = await admin
    .from("site_domains")
    .insert(insertPayload)
    .select("*")
    .single()
  if (insertErr) {
    return { ok: false, error: customDomainErrorMessage("supabase_error", insertErr.message) }
  }

  await safeLogActivity(deps, admin, {
    userId: auth.user.id,
    action: "site_domain_added",
    targetType: "site",
    targetId: siteId,
    siteId,
    details: {
      domain_id: created.id,
      hostname,
      status,
      slug: siteRow.slug,
    },
  })

  return {
    ok: true,
    domain: created,
    siteSlug: siteRow.slug,
  }
}

export async function verifyCustomDomainWithDeps(deps, input) {
  const { authClient, adminClientFactory, vercelAdapter } = deps
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  const domainId = typeof input?.domainId === "string" ? input.domainId.trim() : ""
  if (!siteId) return { ok: false, error: customDomainErrorMessage("invalid_site") }
  if (!domainId) return { ok: false, error: customDomainErrorMessage("invalid_domain_id") }

  const auth = await authorizeDomainCaller(authClient, siteId)
  if (!auth.ok) return auth

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: customDomainErrorMessage("service_unavailable") }
  }

  const { data: siteRow, error: siteErr } = await admin
    .from("sites")
    .select("id, slug")
    .eq("id", siteId)
    .maybeSingle()
  if (siteErr) {
    return { ok: false, error: customDomainErrorMessage("supabase_error", siteErr.message) }
  }
  if (!siteRow) {
    return { ok: false, error: customDomainErrorMessage("site_not_found") }
  }

  const { data: domainRow, error: readErr } = await admin
    .from("site_domains")
    .select("*")
    .eq("id", domainId)
    .eq("site_id", siteId)
    .maybeSingle()
  if (readErr) {
    return { ok: false, error: customDomainErrorMessage("supabase_error", readErr.message) }
  }
  if (!domainRow) {
    return { ok: false, error: customDomainErrorMessage("domain_not_found") }
  }

  const hostname = domainRow.hostname
  const verificationToken = domainRow.verification_token
  const now = new Date().toISOString()

  const verifyRes = await vercelAdapter.verifyProjectDomain({
    hostname,
    verificationToken,
  })

  let nextStatus = domainRow.status
  let nextErrorMessage = null
  let nextVerifiedAt = domainRow.verified_at ?? null
  let nextRecords = computeDnsInstructions({
    hostname,
    verificationToken,
    vercelVerificationRecords: verifyRes.verification ?? [],
  })

  if (!verifyRes.ok) {
    nextStatus = "error"
    nextErrorMessage = verifyRes.error || "Domain verification failed."
    nextRecords = Array.isArray(domainRow.verification_records) && domainRow.verification_records.length > 0
      ? domainRow.verification_records
      : nextRecords
  } else if (verifyRes.verified) {
    const configRes = await vercelAdapter.getDomainConfig({ hostname })
    if (!configRes.ok) {
      nextStatus = "error"
      nextErrorMessage = configRes.error || "Could not inspect DNS configuration."
    } else if (configRes.misconfigured) {
      nextStatus = "verifying"
      nextErrorMessage =
        configRes.errorMessage
        || "Domain ownership verified, but DNS routing record (CNAME/A) has not finished propagating yet."
    } else {
      nextStatus = "active"
      nextVerifiedAt = nextVerifiedAt ?? now
      nextErrorMessage = null
    }
  } else {
    nextStatus = "pending_dns"
    nextErrorMessage = verifyRes.errorMessage ?? null
  }

  const updatePayload = {
    status: nextStatus,
    verification_records: nextRecords,
    error_message: nextErrorMessage,
    verified_at: nextVerifiedAt,
    last_checked_at: now,
    updated_at: now,
  }

  const { data: updated, error: updateErr } = await admin
    .from("site_domains")
    .update(updatePayload)
    .eq("id", domainId)
    .eq("site_id", siteId)
    .select("*")
    .single()
  if (updateErr) {
    return { ok: false, error: customDomainErrorMessage("supabase_error", updateErr.message) }
  }

  await safeLogActivity(deps, admin, {
    userId: auth.user.id,
    action: "site_domain_verified",
    targetType: "site",
    targetId: siteId,
    siteId,
    details: {
      domain_id: domainId,
      hostname,
      status: nextStatus,
      verified: nextStatus === "active",
      slug: siteRow.slug,
    },
  })

  return {
    ok: true,
    domain: updated,
    siteSlug: siteRow.slug,
  }
}

export async function setPrimaryCustomDomainWithDeps(deps, input) {
  const { authClient, adminClientFactory } = deps
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  const domainId = typeof input?.domainId === "string" ? input.domainId.trim() : ""
  const isPrimary = input?.isPrimary === undefined ? true : Boolean(input.isPrimary)

  if (!siteId) return { ok: false, error: customDomainErrorMessage("invalid_site") }
  if (!domainId) return { ok: false, error: customDomainErrorMessage("invalid_domain_id") }

  const auth = await authorizeDomainCaller(authClient, siteId)
  if (!auth.ok) return auth

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: customDomainErrorMessage("service_unavailable") }
  }

  const { data: siteRow, error: siteErr } = await admin
    .from("sites")
    .select("id, slug")
    .eq("id", siteId)
    .maybeSingle()
  if (siteErr) {
    return { ok: false, error: customDomainErrorMessage("supabase_error", siteErr.message) }
  }
  if (!siteRow) {
    return { ok: false, error: customDomainErrorMessage("site_not_found") }
  }

  const { data: domainRow, error: readErr } = await admin
    .from("site_domains")
    .select("*")
    .eq("id", domainId)
    .eq("site_id", siteId)
    .maybeSingle()
  if (readErr) {
    return { ok: false, error: customDomainErrorMessage("supabase_error", readErr.message) }
  }
  if (!domainRow) {
    return { ok: false, error: customDomainErrorMessage("domain_not_found") }
  }

  if (isPrimary && domainRow.status !== "active") {
    return {
      ok: false,
      code: "primary_requires_active",
      error: customDomainErrorMessage("primary_requires_active"),
    }
  }

  const now = new Date().toISOString()
  if (isPrimary) {
    const { error: clearErr } = await admin
      .from("site_domains")
      .update({ is_primary: false, updated_at: now })
      .eq("site_id", siteId)
      .eq("is_primary", true)
    if (clearErr) {
      return { ok: false, error: customDomainErrorMessage("supabase_error", clearErr.message) }
    }
  }

  const { data: updated, error: updateErr } = await admin
    .from("site_domains")
    .update({ is_primary: isPrimary, updated_at: now })
    .eq("id", domainId)
    .eq("site_id", siteId)
    .select("*")
    .single()
  if (updateErr) {
    return { ok: false, error: customDomainErrorMessage("supabase_error", updateErr.message) }
  }

  await safeLogActivity(deps, admin, {
    userId: auth.user.id,
    action: "site_domain_primary_set",
    targetType: "site",
    targetId: siteId,
    siteId,
    details: {
      domain_id: domainId,
      hostname: domainRow.hostname,
      is_primary: isPrimary,
      slug: siteRow.slug,
    },
  })

  return {
    ok: true,
    domain: updated,
    siteSlug: siteRow.slug,
  }
}

export async function removeCustomDomainWithDeps(deps, input) {
  const { authClient, adminClientFactory, vercelAdapter } = deps
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  const domainId = typeof input?.domainId === "string" ? input.domainId.trim() : ""
  if (!siteId) return { ok: false, error: customDomainErrorMessage("invalid_site") }
  if (!domainId) return { ok: false, error: customDomainErrorMessage("invalid_domain_id") }

  const auth = await authorizeDomainCaller(authClient, siteId)
  if (!auth.ok) return auth

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: customDomainErrorMessage("service_unavailable") }
  }

  const { data: siteRow, error: siteErr } = await admin
    .from("sites")
    .select("id, slug")
    .eq("id", siteId)
    .maybeSingle()
  if (siteErr) {
    return { ok: false, error: customDomainErrorMessage("supabase_error", siteErr.message) }
  }
  if (!siteRow) {
    return { ok: false, error: customDomainErrorMessage("site_not_found") }
  }

  const { data: domainRow, error: readErr } = await admin
    .from("site_domains")
    .select("*")
    .eq("id", domainId)
    .eq("site_id", siteId)
    .maybeSingle()
  if (readErr) {
    return { ok: false, error: customDomainErrorMessage("supabase_error", readErr.message) }
  }
  if (!domainRow) {
    return { ok: false, error: customDomainErrorMessage("domain_not_found") }
  }

  const removeVercelRes = await vercelAdapter.removeProjectDomain({
    hostname: domainRow.hostname,
  })
  if (!removeVercelRes.ok) {
    return {
      ok: false,
      code: "vercel_error",
      error: customDomainErrorMessage("vercel_error", removeVercelRes.error),
    }
  }

  const { error: deleteErr } = await admin
    .from("site_domains")
    .delete()
    .eq("id", domainId)
    .eq("site_id", siteId)
  if (deleteErr) {
    return { ok: false, error: customDomainErrorMessage("supabase_error", deleteErr.message) }
  }

  await safeLogActivity(deps, admin, {
    userId: auth.user.id,
    action: "site_domain_removed",
    targetType: "site",
    targetId: siteId,
    siteId,
    details: {
      domain_id: domainId,
      hostname: domainRow.hostname,
      was_primary: Boolean(domainRow.is_primary),
      slug: siteRow.slug,
    },
  })

  return {
    ok: true,
    removedHostname: domainRow.hostname,
    siteSlug: siteRow.slug,
  }
}
