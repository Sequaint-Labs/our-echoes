import { createHmac, timingSafeEqual } from "node:crypto"

function relationMissing(error) {
  if (!error || typeof error !== "object") return false
  const msg = typeof error.message === "string" ? error.message : ""
  const code = typeof error.code === "string" ? error.code : ""
  return code === "PGRST205" || msg.includes("schema cache")
}

export function signFamilyInviteToken({ siteId, version = 1, secret }) {
  const cleanSiteId = typeof siteId === "string" ? siteId.trim() : ""
  const cleanVersion = Number.isFinite(Number(version)) ? Math.max(1, Math.floor(Number(version))) : 1
  if (!cleanSiteId || !secret) {
    throw new Error("siteId and secret are required to sign family invite token")
  }
  const payload = `v${cleanVersion}.${cleanSiteId}`
  const sig = createHmac("sha256", String(secret)).update(payload).digest("hex")
  return `${payload}.${sig}`
}

export function verifyFamilyInviteToken({ token, siteId, expectedVersion = 1, secret }) {
  if (typeof token !== "string" || !token || !siteId || !secret) return false
  const parts = token.trim().split(".")
  if (parts.length !== 3) return false
  const [verPart, tokenSiteId, sigHex] = parts
  if (tokenSiteId !== siteId) return false
  if (verPart !== `v${Math.max(1, Math.floor(Number(expectedVersion) || 1))}`) {
    return false
  }
  const payload = `${verPart}.${tokenSiteId}`
  const expectedSigHex = createHmac("sha256", String(secret)).update(payload).digest("hex")
  try {
    const a = Buffer.from(sigHex, "hex")
    const b = Buffer.from(expectedSigHex, "hex")
    if (a.length !== b.length) return false
    return timingSafeEqual(a, b)
  } catch {
    return false
  }
}

export async function redeemFamilyInviteWithDeps(deps, input) {
  const { authClient, adminClientFactory, secret, logActivity } = deps
  const siteId = typeof input?.siteId === "string" ? input.siteId.trim() : ""
  const token = typeof input?.token === "string" ? input.token.trim() : ""

  if (!siteId || !token) {
    return { ok: false, error: "This family invitation link is incomplete or invalid." }
  }

  const { data: userData } = await authClient.auth.getUser()
  const user = userData?.user ?? null
  if (!user) {
    return { ok: false, error: "Please sign in first to accept your family invitation." }
  }

  let admin
  try {
    admin = adminClientFactory()
  } catch {
    return { ok: false, error: "Server is missing Supabase service role credentials." }
  }

  const { data: site, error: siteErr } = await admin
    .from("sites")
    .select("id, slug, suspended_at, deleted_at")
    .eq("id", siteId)
    .maybeSingle()

  if (siteErr || !site || site.deleted_at || site.suspended_at) {
    return { ok: false, error: "This memorial site could not be found." }
  }

  let expectedVersion = 1
  const { data: versionRow, error: verErr } = await admin
    .from("site_settings")
    .select("value")
    .eq("site_id", siteId)
    .eq("key", "family_invite_version")
    .maybeSingle()

  if (!verErr && versionRow?.value) {
    const parsed = Number(versionRow.value)
    if (Number.isFinite(parsed) && parsed >= 1) {
      expectedVersion = Math.floor(parsed)
    }
  }

  const valid = verifyFamilyInviteToken({
    token,
    siteId,
    expectedVersion,
    secret,
  })
  if (!valid) {
    return {
      ok: false,
      error: "This family invitation link is invalid or has been replaced by a newer link.",
    }
  }

  const { data: existing, error: existingErr } = await admin
    .from("site_memberships")
    .select("user_id, role, is_family, suspended_at")
    .eq("site_id", siteId)
    .eq("user_id", user.id)
    .maybeSingle()

  if (existingErr && !relationMissing(existingErr)) {
    return { ok: false, error: "Could not verify membership status." }
  }

  if (existing?.suspended_at) {
    return { ok: false, error: "Your access to this memorial has been suspended." }
  }

  let role = "contributor"
  if (!existing) {
    const { error: insertErr } = await admin.from("site_memberships").insert({
      site_id: siteId,
      user_id: user.id,
      role: "contributor",
      is_family: true,
      granted_by: user.id,
    })
    if (insertErr) {
      return { ok: false, error: `Could not join family circle: ${insertErr.message}` }
    }
  } else {
    role = String(existing.role || "contributor")
    if (existing.is_family !== true) {
      const { error: updateErr } = await admin
        .from("site_memberships")
        .update({ is_family: true })
        .eq("site_id", siteId)
        .eq("user_id", user.id)
      if (updateErr) {
        return { ok: false, error: `Could not update family access: ${updateErr.message}` }
      }
    }
  }

  if (logActivity) {
    try {
      await logActivity({
        userId: user.id,
        action: "memorial_member_family_set",
        targetType: "profile",
        targetId: user.id,
        siteId,
        details: {
          via: "family_invite_link",
          isFamily: true,
          role,
        },
      })
    } catch (err) {
      console.error("[family-invite] Failed to log activity:", err)
    }
  }

  return { ok: true, siteId, siteSlug: site.slug, role }
}
