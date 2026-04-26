// Pure ESM core for the deleted-user / author display-name fallback.
// See lib/users/display-name.ts for typed re-exports used in TSX call sites.

export const DELETED_USER_DISPLAY_NAME = "Deleted user"
export const DELETED_USER_INITIALS = "DU"

function trimOrNull(value) {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

export function getAuthorDisplayName(profile) {
  const name = trimOrNull(profile?.full_name ?? null)
  if (name) return name
  const email = trimOrNull(profile?.email ?? null)
  if (email) return email
  return DELETED_USER_DISPLAY_NAME
}

export function isDeletedAuthor(profile) {
  if (!profile) return true
  return !trimOrNull(profile.full_name ?? null) && !trimOrNull(profile.email ?? null)
}
