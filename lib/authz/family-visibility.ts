import type { SupabaseClient } from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/server"
import {
  canUserViewFamilyContentWithDeps,
  evaluateFamilyContentVisibility as evaluateFamilyContentVisibilityRaw,
} from "./family-visibility-core.mjs"

type AnySupabaseClient = SupabaseClient<any, "public", any>

export interface FamilyVisibilityInput {
  userId?: string | null
  siteId?: string | null
  isProfileSuspended?: boolean
  platformMemberships?: Array<{
    role?: string | null
    suspended_at?: string | null
  }>
  siteMemberships?: Array<{
    site_id?: string
    role?: string | null
    is_family?: boolean | null
    is_unmoderated?: boolean | null
    suspended_at?: string | null
  }>
}

export function evaluateFamilyContentVisibility(
  input: FamilyVisibilityInput,
): boolean {
  return evaluateFamilyContentVisibilityRaw(input)
}

export async function canUserViewFamilyContent(
  supabase: AnySupabaseClient,
  userId: string | null | undefined,
  siteId: string | null | undefined,
): Promise<boolean> {
  if (!userId) return false
  return canUserViewFamilyContentWithDeps({
    supabase,
    userId,
    siteId: siteId ?? null,
  })
}

export async function canCurrentUserViewFamilyContent(
  siteId: string | null | undefined,
): Promise<boolean> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return false
  return canUserViewFamilyContent(supabase, user.id, siteId)
}
