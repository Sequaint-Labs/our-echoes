"use server"

import { createClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"
import { logHeart } from "@/lib/activity-log"
import { getAuthorDisplayName } from "@/lib/users/display-name"

export type ContentType = "media" | "message" | "comment"

export interface HeartUser {
  id: string
  full_name: string
}

export interface HeartData {
  count: number
  hasHearted: boolean
  users: HeartUser[]
}

async function resolveContentSiteId(
  contentType: ContentType,
  contentId: string,
): Promise<string | null> {
  const supabase = await createClient()
  const tableName =
    contentType === "message"
      ? "messages"
      : contentType === "comment"
        ? "comments"
        : "media"
  const { data } = await supabase
    .from(tableName)
    .select("site_id")
    .eq("id", contentId)
    .maybeSingle()

  return data?.site_id ?? null
}

function isMissingSiteColumnError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false
  if (!("message" in error)) return false
  return typeof error.message === "string" && /site_id/i.test(error.message)
}

export async function toggleHeart(
  contentType: ContentType,
  contentId: string,
  pathToRevalidate?: string
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()
  const siteId = await resolveContentSiteId(contentType, contentId)
  
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return { success: false, error: "You must be logged in to heart content" }
  }

  // Check if user already hearted this content
  let existingHeartQuery = supabase
    .from("hearts")
    .select("id")
    .eq("user_id", user.id)
    .eq("content_type", contentType)
    .eq("content_id", contentId)
  if (siteId) {
    existingHeartQuery = existingHeartQuery.eq("site_id", siteId)
  }
  const { data: existingHeart } = await existingHeartQuery.single()

  if (existingHeart) {
    // Remove the heart
    const { error } = await supabase
      .from("hearts")
      .delete()
      .eq("id", existingHeart.id)

    if (error) {
      return { success: false, error: "Failed to remove heart" }
    }
    
    // Log the action
    await logHeart(user.id, "heart_remove", contentType, contentId)
  } else {
    // Add a heart
    const payload: Record<string, unknown> = {
      user_id: user.id,
      content_type: contentType,
      content_id: contentId,
    }
    if (siteId) {
      payload.site_id = siteId
    }

    let { error } = await supabase
      .from("hearts")
      .insert(payload)

    if (error && siteId && isMissingSiteColumnError(error)) {
      const fallbackInsert = await supabase
        .from("hearts")
        .insert({
          user_id: user.id,
          content_type: contentType,
          content_id: contentId,
        })
      error = fallbackInsert.error
    }

    if (error) {
      return { success: false, error: "Failed to add heart" }
    }
    
    // Log the action
    await logHeart(user.id, "heart_add", contentType, contentId)

    // Send notification email (fire and forget)
    const siteUrl =
      process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"
    fetch(`${siteUrl}/api/notifications/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "new_heart",
        contentType,
        contentId,
        hearterId: user.id,
      }),
    }).catch((err) => {
      console.error("[Hearts] Failed to send notification:", err)
    })
  }

  if (pathToRevalidate) {
    revalidatePath(pathToRevalidate)
  }

  return { success: true }
}

export async function getHeartData(
  contentType: ContentType,
  contentId: string
): Promise<HeartData> {
  const supabase = await createClient()
  
  const { data: { user } } = await supabase.auth.getUser()

  const { data: hearts, error: heartsError } = await supabase
    .from("hearts")
    .select("user_id")
    .eq("content_type", contentType)
    .eq("content_id", contentId)

  if (heartsError) {
    console.error("[Hearts] Failed to fetch hearts:", heartsError)
    return { count: 0, hasHearted: false, users: [] }
  }

  const heartsList = hearts || []
  const userIds = Array.from(new Set(heartsList.map((heart) => heart.user_id)))

  const { data: profiles, error: profilesError } = userIds.length
    ? await supabase
      .from("profiles")
      .select("id, full_name")
      .in("id", userIds)
    : { data: [], error: null }

  if (profilesError) {
    console.error("[Hearts] Failed to fetch heart user profiles:", profilesError)
  }

  const profileMap = new Map(
    (profiles || []).map((profile) => [profile.id, getAuthorDisplayName(profile)] as const),
  )
  const users: HeartUser[] = userIds.map((userId) => ({
    id: userId,
    full_name: profileMap.get(userId) ?? getAuthorDisplayName(null),
  }))

  const hasHearted = user ? heartsList.some((heart) => heart.user_id === user.id) : false

  return {
    count: heartsList.length,
    hasHearted,
    users,
  }
}

export async function getMultipleHeartData(
  contentType: ContentType,
  contentIds: string[]
): Promise<Record<string, HeartData>> {
  const supabase = await createClient()
  
  const { data: { user } } = await supabase.auth.getUser()

  if (contentIds.length === 0) {
    return {}
  }

  const { data: hearts, error: heartsError } = await supabase
    .from("hearts")
    .select("user_id, content_id")
    .eq("content_type", contentType)
    .in("content_id", contentIds)

  if (heartsError) {
    console.error("[Hearts] Failed to fetch multiple heart records:", heartsError)
    return contentIds.reduce<Record<string, HeartData>>((acc, contentId) => {
      acc[contentId] = { count: 0, hasHearted: false, users: [] }
      return acc
    }, {})
  }

  const heartsList = hearts || []
  const userIds = Array.from(new Set(heartsList.map((heart) => heart.user_id)))
  const { data: profiles, error: profilesError } = userIds.length
    ? await supabase
      .from("profiles")
      .select("id, full_name")
      .in("id", userIds)
    : { data: [], error: null }

  if (profilesError) {
    console.error("[Hearts] Failed to fetch multiple heart user profiles:", profilesError)
  }

  const profileMap = new Map(
    (profiles || []).map((profile) => [profile.id, getAuthorDisplayName(profile)] as const),
  )

  // Group by content_id
  const result: Record<string, HeartData> = {}
  
  for (const contentId of contentIds) {
    const contentHearts = heartsList.filter((h) => h.content_id === contentId)
    
    result[contentId] = {
      count: contentHearts.length,
      hasHearted: user ? contentHearts.some((h) => h.user_id === user.id) : false,
      users: Array.from(new Set(contentHearts.map((h) => h.user_id))).map((userId) => ({
        id: userId,
        full_name: profileMap.get(userId) ?? getAuthorDisplayName(null),
      })),
    }
  }

  return result
}
