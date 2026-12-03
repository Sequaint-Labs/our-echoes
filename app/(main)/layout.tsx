import { cookies, headers } from "next/headers"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Eye, Users } from "lucide-react"
import { HeaderWrapper } from "@/components/header-wrapper"
import { Footer } from "@/components/footer"
import { DraftModeBanner } from "@/components/draft-mode-banner"
import { MemorialReturnBanner } from "@/components/navigation/memorial-return-banner"
import { exitVisitorPreviewAction } from "@/app/admin/actions/preview-visitor"
import { EchoesMark } from "@/components/branding/echoes-mark"
import { PasscodeGateCard } from "@/components/privacy/passcode-gate-card"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { createClient } from "@/lib/supabase/server"
import { getTenantRequestContextFromHeaders } from "@/lib/tenancy/request-context"
import {
  getSiteAvailability,
  getSiteBySlug,
} from "@/lib/tenancy/site-resolver"
import { isVisitorPreviewForSite, PREVIEW_VISITOR_COOKIE_NAME } from "@/lib/tenancy/preview-cookie"
import { getPlatformRolesForUser, getSiteRolesForUser } from "@/lib/authz/memberships"
import { evaluateSiteVisitorAccess } from "@/lib/privacy/site-access-core.mjs"
import { hasUnlockedSitePasscodeCookie } from "@/lib/privacy/site-access"

export const dynamic = "force-dynamic"

async function resolveTenantSite() {
  const headerStore = await headers()
  const ctx = getTenantRequestContextFromHeaders(headerStore)
  const slug = ctx.tenantSlug || headerStore.get("x-oe-query-site")
  if (!slug) return null
  return getSiteBySlug(slug)
}

async function resolveViewerSiteMembership(siteId: string) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return { isPlatformAdmin: false, isSiteMember: false }
  }
  const [platformRoles, memorialRoles] = await Promise.all([
    getPlatformRolesForUser(supabase, user.id),
    getSiteRolesForUser(supabase, user.id, siteId),
  ])
  return {
    isPlatformAdmin: platformRoles.length > 0,
    isSiteMember: memorialRoles.length > 0,
  }
}

function MinimalBrandHeader() {
  return (
    <header className="border-b border-border/60 bg-background/95">
      <div className="container mx-auto flex h-16 items-center justify-between px-4">
        <Link href="https://www.ourechoes.org" className="flex items-center gap-2 text-primary">
          <EchoesMark size={22} plain className="text-primary/80" />
          <span className="font-semibold tracking-tight">OurEchoes.org</span>
        </Link>
        <Button asChild variant="ghost" size="sm">
          <Link href="/auth/login">Sign in</Link>
        </Button>
      </div>
    </header>
  )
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
      const { isPlatformAdmin, isSiteMember } = await resolveViewerSiteMembership(site.id)
      const allowAccess = isPlatformAdmin || isSiteMember

      if (!allowAccess || isPreviewingAsVisitor) {
        if (availability === "deleted") {
          notFound()
        }

        if (availability === "unpublished") {
          return (
            <div className="flex min-h-screen flex-col">
              {isPreviewingAsVisitor ? visitorPreviewBanner : null}
              <HeaderWrapper />
              <main className="flex flex-1 items-center justify-center p-6">
                <div className="max-w-md space-y-3 text-center">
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
            <MinimalBrandHeader />
            <main className="flex flex-1 items-center justify-center p-6">
              <div className="max-w-md space-y-4 text-center">
                <h1 className="text-2xl font-semibold text-primary">
                  This memorial is currently unavailable
                </h1>
                <p className="text-sm text-muted-foreground">
                  This memorial space is temporarily offline. The data is preserved and can be
                  reinstated. If you manage this memorial, please sign in to continue.
                </p>
                <p className="text-xs text-muted-foreground">
                  <Link href="/auth/login" className="underline">
                    Sign in
                  </Link>
                </p>
              </div>
            </main>
            <Footer />
          </div>
        )
      }
    }

    const accessMode = site.access_mode ?? "public"
    if (accessMode === "passcode" || accessMode === "members_only") {
      const [{ isPlatformAdmin, isSiteMember }, hasValidPasscodeCookie] = await Promise.all([
        isPreviewingAsVisitor
          ? Promise.resolve({ isPlatformAdmin: false, isSiteMember: false })
          : resolveViewerSiteMembership(site.id),
        !isPreviewingAsVisitor && accessMode === "passcode"
          ? hasUnlockedSitePasscodeCookie(site)
          : Promise.resolve(false),
      ])

      const decision = evaluateSiteVisitorAccess({
        site,
        isPlatformAdmin,
        isSiteMember,
        hasValidPasscodeCookie,
      })

      if (!decision.allowed) {
        if (decision.gate === "passcode") {
          return (
            <div className="flex min-h-screen flex-col">
              {isPreviewingAsVisitor ? visitorPreviewBanner : null}
              <MinimalBrandHeader />
              <main className="flex flex-1 items-center justify-center p-6">
                <PasscodeGateCard siteId={site.id} />
              </main>
              <Footer />
            </div>
          )
        }

        return (
          <div className="flex min-h-screen flex-col">
            {isPreviewingAsVisitor ? visitorPreviewBanner : null}
            <MinimalBrandHeader />
            <main className="flex flex-1 items-center justify-center p-6">
              <Card className="mx-auto w-full max-w-md border-gold/30 shadow-sm">
                <CardHeader className="space-y-2 text-center">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-secondary/70 text-primary">
                    <Users className="h-5 w-5" />
                  </div>
                  <CardTitle className="text-2xl text-primary">Members-Only Memorial</CardTitle>
                  <CardDescription>
                    This memorial space is private to invited family members and contributors.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-center">
                  <Button asChild className="w-full">
                    <Link href="/auth/login">Sign in to continue</Link>
                  </Button>
                </CardContent>
              </Card>
            </main>
            <Footer />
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
        <div className="flex min-h-screen flex-col">
          <DraftModeBanner siteSlug={site.slug} />
          <HeaderWrapper />
          <main className="flex-1">{children}</main>
          <Footer />
        </div>
      )
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      {!site ? <MemorialReturnBanner /> : null}
      <HeaderWrapper />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  )
}
