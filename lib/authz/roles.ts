export const PLATFORM_ROLES = ["platform_owner", "platform_admin"] as const
export const MEMORIAL_ROLES = ["memorial_owner", "memorial_admin", "contributor"] as const

export type PlatformRole = (typeof PLATFORM_ROLES)[number]
export type MemorialRole = (typeof MEMORIAL_ROLES)[number]

export type CanonicalRoleLabel =
  | "Platform Owner"
  | "Platform Admin"
  | "Memorial Owner"
  | "Memorial Admin"
  | "Contributor"
  | "Visitor"

const ROLE_LABELS: Record<PlatformRole | MemorialRole, CanonicalRoleLabel> = {
  platform_owner: "Platform Owner",
  platform_admin: "Platform Admin",
  memorial_owner: "Memorial Owner",
  memorial_admin: "Memorial Admin",
  contributor: "Contributor",
}

export function toCanonicalRoleLabel(role: PlatformRole | MemorialRole): CanonicalRoleLabel {
  return ROLE_LABELS[role]
}

export function canManagePlatform(roles: readonly PlatformRole[]): boolean {
  return roles.some((role) => role === "platform_owner" || role === "platform_admin")
}

export function canManageMemorial(roles: readonly MemorialRole[]): boolean {
  return roles.some((role) => role === "memorial_owner" || role === "memorial_admin")
}
