"use server"

import { createClient } from "@/lib/supabase/server"
import {
  hasMemorialManagementRole,
  hasPlatformManagementRole,
} from "@/lib/authz/memberships"
import { signFamilyOnlyMediaItems } from "@/lib/authz/family-media-urls"

export async function signAdminFamilyMediaItems<
  T extends {
    visibility: "public" | "family_only"
    file_url: string
    thumbnail_url: string | null
  },
>(siteId: string, items: T[]): Promise<T[]> {
  if (!siteId || !Array.isArray(items) || items.length === 0) {
    return items
  }
  if (!items.some((item) => item?.visibility === "family_only")) {
    return items
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return items

  const [isPlatformManager, isMemorialManager] = await Promise.all([
    hasPlatformManagementRole(supabase, user.id),
    hasMemorialManagementRole(supabase, user.id, siteId),
  ])
  if (!isPlatformManager && !isMemorialManager) {
    return items
  }

  return signFamilyOnlyMediaItems(items, true)
}
