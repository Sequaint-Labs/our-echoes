"use server"

import { createClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"
import { logSettingsChange } from "@/lib/activity-log"

export async function toggleEmailNotifications(): Promise<{
  success: boolean
  enabled?: boolean
  error?: string
}> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return { success: false, error: "You must be logged in" }
  }

  // Get current setting
  const { data: profile } = await supabase
    .from("profiles")
    .select("email_notifications")
    .eq("id", user.id)
    .single()

  const currentValue = profile?.email_notifications ?? true
  const newValue = !currentValue

  // Update setting
  const { error } = await supabase
    .from("profiles")
    .update({ email_notifications: newValue })
    .eq("id", user.id)

  if (error) {
    return { success: false, error: "Failed to update setting" }
  }

  // Log the settings change
  await logSettingsChange(user.id, "email_notifications", newValue)

  revalidatePath("/")

  return { success: true, enabled: newValue }
}

export async function getEmailNotificationsSetting(): Promise<boolean> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return true // Default to true for logged out users
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("email_notifications")
    .eq("id", user.id)
    .single()

  return profile?.email_notifications ?? true
}
