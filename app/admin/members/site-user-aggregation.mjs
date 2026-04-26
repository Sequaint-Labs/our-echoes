// Pure-ESM aggregation for the per-site members admin screen.
//
// Combines explicit `site_memberships` rows with anyone who has authored
// `media`, `messages`, or `comments` for the active site so Memorial Admins
// can manage every user that has engaged with their memorial -- not just the
// users with a role row.
//
// All inputs are raw arrays; the function performs no I/O. Callers are
// expected to have already filtered each array by `site_id`.

const VALID_ROLES = new Set(["memorial_admin", "contributor"])

const ROLE_RANK = {
  memorial_admin: 0,
  contributor: 1,
}

export function normalizeMemorialRole(value) {
  // Tolerate the legacy `memorial_owner` literal: the
  // 20260427100000_collapse_memorial_owner_and_add_unmoderated migration
  // rewrites all stored rows to `memorial_admin`, but a freshly-deployed
  // build can run briefly against a not-yet-migrated database. Treat any
  // such row as a Memorial Admin so the UI doesn't drop them.
  if (value === "memorial_owner") return "memorial_admin"
  return VALID_ROLES.has(value) ? value : null
}

function nameOrEmail(profile) {
  if (!profile) return ""
  return (profile.full_name ?? profile.email ?? "").toString()
}

/**
 * Build the sorted MemberRow list for the members admin screen.
 *
 * @param {object} input
 * @param {Array<{user_id: string|null, role: string, is_family?: boolean|null, is_unmoderated?: boolean|null, suspended_at?: string|null}>} input.memberships
 * @param {Array<{user_id: string|null}>} input.media
 * @param {Array<{user_id: string|null}>} input.messages
 * @param {Array<{user_id: string|null}>} input.comments
 * @param {Array<{id: string, full_name: string|null, email: string|null, created_at?: string|null}>} input.profiles
 * @param {string|null} input.currentUserId
 */
export function buildSiteMemberRows({
  memberships = [],
  media = [],
  messages = [],
  comments = [],
  profiles = [],
  currentUserId = null,
} = {}) {
  const roleByUser = new Map()
  const familyByUser = new Map()
  const unmoderatedByUser = new Map()
  const suspendedAtByUser = new Map()
  for (const m of memberships) {
    if (!m || typeof m.user_id !== "string") continue
    const role = normalizeMemorialRole(m.role)
    if (!role) continue
    roleByUser.set(m.user_id, role)
    familyByUser.set(m.user_id, m.is_family === true)
    unmoderatedByUser.set(m.user_id, m.is_unmoderated === true)
    suspendedAtByUser.set(m.user_id, typeof m.suspended_at === "string" ? m.suspended_at : null)
  }

  const counts = new Map()
  function bump(userId, key) {
    if (typeof userId !== "string" || !userId) return
    let c = counts.get(userId)
    if (!c) {
      c = { media: 0, messages: 0, comments: 0 }
      counts.set(userId, c)
    }
    c[key] += 1
  }
  for (const row of media) bump(row?.user_id, "media")
  for (const row of messages) bump(row?.user_id, "messages")
  for (const row of comments) bump(row?.user_id, "comments")

  const userIds = new Set()
  for (const u of roleByUser.keys()) userIds.add(u)
  for (const u of counts.keys()) userIds.add(u)

  const profileById = new Map()
  for (const p of profiles) {
    if (p && typeof p.id === "string") profileById.set(p.id, p)
  }

  const rows = []
  for (const userId of userIds) {
    const profile = profileById.get(userId)
    const role = roleByUser.get(userId) ?? null
    const c = counts.get(userId) ?? { media: 0, messages: 0, comments: 0 }
    rows.push({
      userId,
      fullName: profile?.full_name ?? null,
      email: profile?.email ?? null,
      role,
      isFamily: familyByUser.get(userId) === true,
      isUnmoderated: unmoderatedByUser.get(userId) === true,
      suspendedAt: suspendedAtByUser.get(userId) ?? null,
      counts: { ...c },
      joinedAt: profile?.created_at ?? null,
      isCurrentUser: currentUserId !== null && userId === currentUserId,
    })
  }

  rows.sort((a, b) => {
    const ar = a.role ? ROLE_RANK[a.role] : 99
    const br = b.role ? ROLE_RANK[b.role] : 99
    if (ar !== br) return ar - br
    const an = nameOrEmail(a).toLowerCase()
    const bn = nameOrEmail(b).toLowerCase()
    return an.localeCompare(bn)
  })

  return rows
}

export function collectDistinctUserIds(rows) {
  const out = new Set()
  for (const r of rows ?? []) {
    if (r && typeof r.user_id === "string" && r.user_id) out.add(r.user_id)
  }
  return out
}
