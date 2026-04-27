const ERROR_MESSAGES = {
  not_authenticated: "You must be signed in.",
  forbidden: "You do not have permission to manage donation test flags.",
  invalid_intent_id: "A donation intent id is required.",
  invalid_is_test: "Test flag must be true or false.",
  intent_not_found: "Donation intent was not found.",
  service_unavailable: "Server is missing Supabase service role credentials.",
  supabase_error: "Failed to update donation test flag.",
}

export function donationTestFlagErrorMessage(code, detail) {
  if (code === "supabase_error" && detail) {
    return `Failed to update donation test flag: ${detail}`
  }
  return ERROR_MESSAGES[code] ?? "Failed to update donation test flag."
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
    .filter((role) => role === "platform_owner" || role === "platform_admin")
}

/**
 * @param {{
 *   authClient: any,
 *   adminClientFactory: () => any,
 * }} deps
 * @param {{ donationIntentId: string, isTest: boolean }} input
 */
export async function setDonationTestFlagWithDeps(deps, input) {
  const donationIntentId =
    typeof input?.donationIntentId === "string" ? input.donationIntentId.trim() : ""
  if (!donationIntentId) {
    return { ok: false, error: donationTestFlagErrorMessage("invalid_intent_id") }
  }
  if (typeof input?.isTest !== "boolean") {
    return { ok: false, error: donationTestFlagErrorMessage("invalid_is_test") }
  }

  const { data: userData } = await deps.authClient.auth.getUser()
  const user = userData?.user ?? null
  if (!user) return { ok: false, error: donationTestFlagErrorMessage("not_authenticated") }

  const platformRoles = await getActivePlatformRoles(deps.authClient, user.id)
  if (platformRoles.length === 0) {
    return { ok: false, error: donationTestFlagErrorMessage("forbidden") }
  }

  let admin
  try {
    admin = deps.adminClientFactory()
  } catch {
    return { ok: false, error: donationTestFlagErrorMessage("service_unavailable") }
  }

  const { data: intentRow, error: readError } = await admin
    .from("donation_intents")
    .select("id, is_test")
    .eq("id", donationIntentId)
    .maybeSingle()
  if (readError) {
    return { ok: false, error: donationTestFlagErrorMessage("supabase_error", readError.message) }
  }
  if (!intentRow) {
    return { ok: false, error: donationTestFlagErrorMessage("intent_not_found") }
  }

  const previous = intentRow.is_test === true
  const next = input.isTest
  if (previous === next) {
    return { ok: true, donationIntentId, isTest: next, changed: false }
  }

  const now = new Date().toISOString()
  const intentUpdate = await admin
    .from("donation_intents")
    .update({ is_test: next, updated_at: now })
    .eq("id", donationIntentId)
  if (intentUpdate.error) {
    return {
      ok: false,
      error: donationTestFlagErrorMessage("supabase_error", intentUpdate.error.message),
    }
  }

  const receiptUpdate = await admin
    .from("donation_receipts")
    .update({ is_test: next, updated_at: now })
    .eq("donation_intent_id", donationIntentId)
  if (receiptUpdate.error) {
    return {
      ok: false,
      error: donationTestFlagErrorMessage("supabase_error", receiptUpdate.error.message),
    }
  }

  return { ok: true, donationIntentId, isTest: next, changed: true }
}
