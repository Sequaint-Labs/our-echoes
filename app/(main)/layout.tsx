import { cookies, headers } from "next/headers"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Eye } from "lucide-react"
import { HeaderWrapper } from "@/components/header-wrapper"
import { Footer } from "@/components/footer"
import { DraftModeBanner } from "@/components/draft-mode-banner"
import { MemorialReturnBanner } from "@/components/navigation/memorial-return-banner"
import { exitVisitorPreviewAction } from "@/app/admin/actions/preview-visitor"
import { Button } from "@/components/ui/button"
import { createClient } from "@/lib/supabase/server"
import { getTenantRequestContextFromHeaders } from "@/lib/tenancy/request-context"
import {
  getSiteAvailability,
  getSiteBySlug,
} from "@/lib/tenancy/site-resolver"
import { isVisitorPreviewForSite, PREVIEW_VISITOR_COOKIE_NAME } from "@/lib/tenancy/preview-cookie"
import { getPlatformRolesForUser, getSiteRolesForUser } from "@/lib/authz/memberships"

// Render this on every request because suspended/deleted/unpublished state
// is host-driven and changes outside of normal cache invalidation.
export const dynamic = "force-dynamic"

async function resolveTenantSite() {
  const headerStore = await headers()
  const ctx = getTenantRequestContextFromHeaders(headerStore)
  if (!ctx.tenantSlug) return null
  return getSiteBySlug(ctx.tenantSlug)
}

export default async function MainLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const site = await resolveTenantSite()
  const cookieStore = await cookies()
  const isPreviewingAsVisitor = isVisitorPreviewForSite(
    cookieStore.get(PREVIEW_VISITOR_COOKIE_NAME)?.value,
    site?.slug,
  )

  const visitorPreviewBanner =
    site && isPreviewingAsVisitor ? (
      <div className="border-b border-stone-300 bg-stone-100 px-4 py-2 text-xs text-stone-700">
        <div className="container mx-auto flex max-w-6xl items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            Previewing as a visitor ({site.slug}.OurEchoes.org)
          </span>
          <form action={exitVisitorPreviewAction}>
            <Button type="submit" size="sm" variant="outline" className="h-7 px-2.5 text-xs">
              Return to Admin
            </Button>
          </form>
        </div>
      </div>
    ) : null

  if (site) {
    const availability = getSiteAvailability(site)
    if (availability !== "available") {
      const supabase = await createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()
      let allowAccess = false
      if (user) {
        const [platformRoles, memorialRoles] = await Promise.all([
          getPlatformRolesForUser(supabase, user.id),
          getSiteRolesForUser(supabase, user.id, site.id),
        ])
        if (platformRoles.length > 0) allowAccess = true
        else if (memorialRoles.length > 0) allowAccess = true
      }

      if (!allowAccess || isPreviewingAsVisitor) {
        if (availability === "deleted") {
          notFound()
        }

        if (availability === "unpublished") {
          // Keep brand chrome visible so the host stays valid; do NOT leak
          // the deceased's name beyond what the brand label already shows.
          return (
            <div className="flex min-h-screen flex-col">
              {isPreviewingAsVisitor ? visitorPreviewBanner : null}
              <HeaderWrapper />
              <main className="flex flex-1 items-center justify-center p-6">
                <div className="max-w-md text-center space-y-3">
                  <h1 className="text-2xl font-semibold text-primary">
                    This memorial is being prepared
                  </h1>
                  <p className="text-sm text-muted-foreground">
                    Please check back later.
                  </p>
                </div>
              </main>
              <Footer />
            </div>
          )
        }

        return (
          <div className="flex min-h-screen flex-col">
            {isPreviewingAsVisitor ? visitorPreviewBanner : null}
            <main className="flex flex-1 items-center justify-center p-6">
              <div className="max-w-md text-center space-y-4">
                <h1 className="text-2xl font-semibold text-primary">
                  This memorial is currently unavailable
                </h1>
                <p className="text-sm text-muted-foreground">
                  {site.name ?? site.slug} is temporarily offline. The data is preserved and can be
                  reinstated. If you manage this memorial, please sign in to continue.
                </p>
                <p className="text-xs text-muted-foreground">
                  <Link href="/auth/login" className="underline">
                    Sign in
                  </Link>
                </p>
              </div>
            </main>
          </div>
        )
      }
    }

    if (isPreviewingAsVisitor) {
      return (
        <div className="flex flex-col min-h-screen">
          {visitorPreviewBanner}
          <HeaderWrapper />
          <main className="flex-1">{children}</main>
          <Footer />
        </div>
      )
    }

    // Admin-allowed render path. Show a draft banner above the chrome when
    // the site is in unpublished state so admins know visitors can't see it.
    if (availability === "unpublished") {
      return (
        <div className="flex flex-col min-h-screen">
          <DraftModeBanner siteSlug={site.slug} />
          <HeaderWrapper />
          <main className="flex-1">{children}</main>
          <Footer />
        </div>
      )
    }
  }

  return (
    <div className="flex flex-col min-h-screen">
      {!site ? <MemorialReturnBanner /> : null}
      <HeaderWrapper />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  )
}
