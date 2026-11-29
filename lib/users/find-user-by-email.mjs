// Pure ESM helpers for paginated auth-user lookup and profile-indexed email lookup.
// Eliminates silent 200-user truncation across admin member and platform admin flows.

function isMissingRelation(error) {
  if (!error || typeof error !== "object") return false
  const message = typeof error.message === "string" ? error.message : ""
  const code = typeof error.code === "string" ? error.code : ""
  return code === "PGRST205" || message.includes("schema cache")
}

export async function listAllAuthUsers(
  adminClient,
  { perPage = 200, maxPages = 50 } = {},
) {
  const allUsers = []
  let firstPageLeadId = null

  for (let page = 1; page <= maxPages; page += 1) {
    const existing = await adminClient.auth.admin.listUsers({ page, perPage })
    if (existing?.error) {
      return { ok: false, error: existing.error.message || "Failed to list auth users.", users: [] }
    }
    const users = existing?.data?.users ?? []
    if (page === 1) {
      firstPageLeadId = users[0]?.id ?? null
    } else if (
      !existing?.data?.nextPage &&
      firstPageLeadId &&
      users[0]?.id === firstPageLeadId
    ) {
      // Defensive break for simple test mocks that ignore `page` and return the same array.
      break
    }

    allUsers.push(...users)

    if (users.length === 0) break
    if (!existing?.data?.nextPage && users.length < perPage) break
  }

  return { ok: true, users: allUsers }
}

export async function findExistingUserIdByEmail(
  adminClient,
  email,
  { perPage = 200, maxPages = 50 } = {},
) {
  const normalized = typeof email === "string" ? email.trim().toLowerCase() : ""
  if (!normalized) return { ok: true, userId: null }

  if (typeof adminClient.from === "function") {
    const profileTable = adminClient.from("profiles")
    if (profileTable && typeof profileTable.select === "function") {
      const profileRes = await profileTable
        .select("id, email")
        .eq("email", normalized)
        .maybeSingle()

      if (profileRes?.error && !isMissingRelation(profileRes.error)) {
        return {
          ok: false,
          error: profileRes.error.message || "Failed to look up profile by email.",
        }
      }
      if (profileRes?.data?.id) {
        return { ok: true, userId: String(profileRes.data.id) }
      }
    }
  }

  let firstPageLeadId = null
  for (let page = 1; page <= maxPages; page += 1) {
    const existing = await adminClient.auth.admin.listUsers({ page, perPage })
    if (existing?.error) {
      return {
        ok: false,
        error: existing.error.message || "Failed to list auth users.",
      }
    }
    const users = existing?.data?.users ?? []
    if (page === 1) {
      firstPageLeadId = users[0]?.id ?? null
    } else if (
      !existing?.data?.nextPage &&
      firstPageLeadId &&
      users[0]?.id === firstPageLeadId
    ) {
      break
    }

    const match = users.find((u) => (u.email ?? "").toLowerCase() === normalized)
    if (match) {
      return { ok: true, userId: String(match.id) }
    }

    if (users.length === 0) break
    if (!existing?.data?.nextPage && users.length < perPage) break
  }

  return { ok: true, userId: null }
}
