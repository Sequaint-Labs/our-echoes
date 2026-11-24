"use server"

import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { PREVIEW_VISITOR_COOKIE_NAME } from "@/lib/tenancy/preview-cookie"

export async function enterVisitorPreviewAction(siteSlug: string) {
  const cleanSlug = siteSlug.trim().toLowerCase()
  const cookieStore = await cookies()
  cookieStore.set(PREVIEW_VISITOR_COOKIE_NAME, cleanSlug, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60, // 1 hour
  })
  redirect("/")
}

export async function exitVisitorPreviewAction() {
  const cookieStore = await cookies()
  cookieStore.delete(PREVIEW_VISITOR_COOKIE_NAME)
  redirect("/admin/site-setup")
}
