"use server"

import { revalidatePath } from "next/cache"
import { hasMemorialManagementRole, hasPlatformManagementRole } from "@/lib/authz/memberships"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"

export type ThemeAssignmentState = {
  status: "idle" | "error" | "success"
  message: string | null
}

export const INITIAL_THEME_ASSIGNMENT_STATE: ThemeAssignmentState = {
  status: "idle",
  message: null,
}

function parseBoolean(value: FormDataEntryValue | null): boolean {
  return String(value ?? "").toLowerCase() === "true"
}

function isSchemaMissingError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false
  const message = "message" in error && typeof error.message === "string" ? error.message : ""
  const code = "code" in error && typeof error.code === "string" ? error.code : ""
  return (
    code === "PGRST205"
    || message.includes("relation")
    || message.includes("schema cache")
    || message.includes("does not exist")
  )
}

export async function updateSiteThemeAssignmentAction(
  _prev: ThemeAssignmentState,
  formData: FormData,
): Promise<ThemeAssignmentState> {
  const siteId = String(formData.get("siteId") ?? "")
  const siteSlug = String(formData.get("siteSlug") ?? "")
  const themeKey = String(formData.get("themeKey") ?? "")
  const pinned = parseBoolean(formData.get("pinned"))

  if (!siteId || !themeKey) {
    return {
      status: "error",
      message: "Site and theme are required.",
    }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return {
      status: "error",
      message: "Please sign in to update theme assignment.",
    }
  }

  const [canManagePlatform, canManageMemorial] = await Promise.all([
    hasPlatformManagementRole(supabase, user.id),
    hasMemorialManagementRole(supabase, user.id, siteId),
  ])

  if (!canManagePlatform && !canManageMemorial) {
    return {
      status: "error",
      message: "You do not have permission to update this site's theme.",
    }
  }

  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
  } catch {
    return {
      status: "error",
      message: "Service-role credentials are not configured.",
    }
  }

  try {
    let themeQuery = admin
      .from("theme_catalog")
      .select("id, is_published")
      .eq("key", themeKey)

    if (!canManagePlatform) {
      themeQuery = themeQuery.eq("is_published", true)
    }

    const { data: theme, error: themeError } = await themeQuery.maybeSingle()

    if (themeError) {
      if (isSchemaMissingError(themeError)) {
        return {
          status: "error",
          message: "Theme tables are unavailable. Apply Phase 5 migration first.",
        }
      }
      throw themeError
    }

    if (!theme) {
      return {
        status: "error",
        message: "Selected theme is not available for assignment.",
      }
    }

    const { error: assignmentError } = await admin
      .from("site_theme_assignments")
      .upsert(
        {
          site_id: siteId,
          theme_id: theme.id,
          pinned,
          assigned_by: user.id,
        },
        { onConflict: "site_id" },
      )

    if (assignmentError) {
      if (isSchemaMissingError(assignmentError)) {
        return {
          status: "error",
          message: "Theme assignments table is unavailable. Apply Phase 5 migration first.",
        }
      }
      throw assignmentError
    }

    const siteQuery = siteSlug ? `?site=${encodeURIComponent(siteSlug)}` : ""
    revalidatePath(`/admin${siteQuery}`)
    revalidatePath(`/admin/site-setup${siteQuery}`)
    revalidatePath("/")

    return {
      status: "success",
      message: "Theme assignment updated.",
    }
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Failed to update theme assignment.",
    }
  }
}
