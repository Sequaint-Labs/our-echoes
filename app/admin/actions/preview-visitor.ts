"use server"

import { cookies, headers } from "next/headers"
import { redirect } from "next/navigation"
import { PREVIEW_VISITOR_COOKIE_NAME } from "@/lib/tenancy/preview-cookie"

function parseHostInfo(rawHost: string | null) {
  const cleanHost = (rawHost ?? "").split(",")[0].trim().toLowerCase()
  const [hostnameRaw, port = ""] = cleanHost.split(":")
  const hostname = hostnameRaw.replace(/\.$/, "")
  const isCanonicalApexOrSubdomain =
    hostname === "ourechoes.org" || hostname.endsWith(".ourechoes.org")
  const cookieDomain = isCanonicalApexOrSubdomain ? ".ourechoes.org" : undefined
  return { hostname, port, cookieDomain }
}

export async function enterVisitorPreviewAction(siteSlug: string) {
  const cleanSlug = siteSlug.trim().toLowerCase()
  const headerStore = await headers()
  const { hostname, port, cookieDomain } = parseHostInfo(
    headerStore.get("x-forwarded-host") ?? headerStore.get("host"),
  )

  const cookieStore = await cookies()
  cookieStore.set(PREVIEW_VISITOR_COOKIE_NAME, cleanSlug, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    ...(cookieDomain ? { domain: cookieDomain } : {}),
    maxAge: 60 * 60, // 1 hour
  })

  if (hostname === "ourechoes.org" || hostname === "www.ourechoes.org") {
    redirect(`https://${cleanSlug}.ourechoes.org/`)
  }
  if (hostname === "localhost") {
    redirect(`http://${cleanSlug}.localhost${port ? `:${port}` : ""}/`)
  }
  redirect("/")
}

export async function exitVisitorPreviewAction() {
  const headerStore = await headers()
  const { cookieDomain } = parseHostInfo(
    headerStore.get("x-forwarded-host") ?? headerStore.get("host"),
  )
  const cookieStore = await cookies()
  if (cookieDomain) {
    cookieStore.set(PREVIEW_VISITOR_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      domain: cookieDomain,
      maxAge: 0,
    })
  } else {
    cookieStore.delete(PREVIEW_VISITOR_COOKIE_NAME)
  }
  redirect("/admin/site-setup")
}
