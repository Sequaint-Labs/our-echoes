"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useState, useEffect, useTransition } from "react"
import { Menu, Settings, LogOut, MessageSquarePlus, Clock3, Bell, BellOff } from "lucide-react"
import { ShareDropdown } from "@/components/sharing/share-dropdown"
import { Button } from "@/components/ui/button"
import { FeedbackDialog } from "@/components/feedback/feedback-dialog"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { createClient } from "@/lib/supabase/client"
import { logClientAuthEvent } from "@/lib/auth/log-auth-event"
import { GoldFlourish } from "@/components/gold-flourish"
import { EchoesMark } from "@/components/branding/echoes-mark"
import { toggleEmailNotifications } from "@/app/actions/settings"
import { toast } from "sonner"

export type HeaderUserData = {
  id: string
  email: string | null
  canManagePlatform: boolean
  canManageAnyMemorial: boolean
  fullName: string | null
  emailNotifications: boolean
  pendingContributionsCount: number
}

interface HeaderClientProps {
  initialUserData: HeaderUserData | null
  initialSiteSlug?: string | null
  initialSiteName?: string | null
  initialPersonName?: string | null
  initialKnownAs?: string | null
}

export function HeaderClient({
  initialUserData,
  initialSiteSlug = null,
  initialSiteName = null,
  initialPersonName = null,
  initialKnownAs = null,
}: HeaderClientProps) {
  const pathname = usePathname()
  const router = useRouter()
  const [userData, setUserData] = useState<HeaderUserData | null>(initialUserData)
  const [emailNotifications, setEmailNotifications] = useState(initialUserData?.emailNotifications ?? true)
  const [siteSlug, setSiteSlug] = useState<string | null>(initialSiteSlug)
  const [siteName, setSiteName] = useState<string | null>(initialSiteName)
  const [personName, setPersonName] = useState<string | null>(initialPersonName)
  const [knownAs, setKnownAs] = useState<string | null>(initialKnownAs)
  const [isTenantHost, setIsTenantHost] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const [supabase] = useState(() => createClient())
  const [isPending, startTransition] = useTransition()

  // Listen for auth state changes (sign out, sign in from another tab)
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        setUserData(null)
      } else if (event === "SIGNED_IN" && !userData && session?.user) {
        // User signed in - refresh the page to get new server data
        router.refresh()
      }
    })

    return () => subscription.unsubscribe()
  }, [supabase, userData, router])

  useEffect(() => {
    if (typeof window === "undefined") return
    const params = new URLSearchParams(window.location.search)
    const querySiteSlug = params.get("site")
    const bodySiteSlug = document.body.dataset.siteSlug || null
    const bodySiteName = document.body.dataset.siteName || null
    const bodyMemorialName = document.body.dataset.memorialName || null
    const bodyMemorialKnownAs = document.body.dataset.memorialKnownAs || null
    const bodySiteSource = document.body.dataset.siteSource || null
    setSiteSlug(querySiteSlug || bodySiteSlug)
    setSiteName(bodySiteName)
    setPersonName(bodyMemorialName)
    setKnownAs(bodyMemorialKnownAs)
    setIsTenantHost(bodySiteSource === "tenant-host")
  }, [pathname])

  const handleSignOut = async () => {
    await logClientAuthEvent("user_logout", { stage: "header" })
    await supabase.auth.signOut()
    setUserData(null)
    window.location.href = "/"
  }

  const handleToggleEmailNotifications = () => {
    // Optimistic update
    const previousValue = emailNotifications
    setEmailNotifications(!previousValue)
    
    startTransition(async () => {
      const result = await toggleEmailNotifications()
      if (result.success) {
        toast.success(result.enabled ? "Email notifications enabled" : "Email notifications disabled")
      } else {
        // Revert on error
        setEmailNotifications(previousValue)
        toast.error(result.error || "Failed to update setting")
      }
    })
  }

  const closeMenu = () => setIsOpen(false)
  const hasSiteContext = Boolean(siteSlug)
  const familiarName =
    (knownAs ?? "").trim()
    || (personName ?? siteName ?? "").trim().split(/\s+/)[0]
    || ""
  const aboutLabel = familiarName ? `About ${familiarName}` : "About Memorial"
  const brandLabel =
    personName?.trim()
    || (knownAs ?? "").trim()
    || siteName?.trim()
    || "Memorial Site"
  const navigation = hasSiteContext
    ? [
        { name: "Home", href: "/" },
        { name: "Gallery", href: "/gallery" },
        { name: "Messages", href: "/messages" },
        { name: "Timeline", href: "/timeline" },
        { name: aboutLabel, href: "/about" },
      ]
    : [
        { name: "Home", href: "/" },
        { name: "Create Memorial", href: "/create" },
        { name: "Our Story", href: "/our-story" },
        { name: "Support", href: "/support" },
      ]
  const withSiteQuery = (href: string) => {
    if (!siteSlug) return href
    if (isTenantHost) return href
    return `${href}${href.includes("?") ? "&" : "?"}site=${encodeURIComponent(siteSlug)}`
  }

  const navItemBase =
    "block rounded-md border-l-2 border-transparent py-3 pl-4 pr-4 text-lg font-medium transition-colors"
  const navItemInactive = "text-muted-foreground hover:bg-muted/50 hover:text-primary"
  const navItemActive = "border-gold bg-primary/5 text-primary"

  const NavLinks = () => (
    <>
      {navigation.map((item) => {
        const isActive = pathname === item.href
        return (
          <Link
            key={item.name}
            href={withSiteQuery(item.href)}
            onClick={closeMenu}
            className={`${navItemBase} ${isActive ? navItemActive : navItemInactive}`}
          >
            {item.name}
          </Link>
        )
      })}
    </>
  )

  return (
    <header className="sticky top-0 z-50 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 relative">
      <div className="container mx-auto px-4">
        <div className="relative flex h-16 w-full items-center justify-between">
          <Link
            href={withSiteQuery("/")}
            className="inline-flex items-center gap-2 text-lg font-semibold text-primary hover:text-primary/80 transition-colors"
          >
            <EchoesMark size={22} plain className="shrink-0 text-primary/80" />
            <span>
              {hasSiteContext
                ? brandLabel
                : (siteName?.trim() || "OurEchoes.org")}
            </span>
          </Link>
          {userData && userData.pendingContributionsCount > 0 && (
            <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 px-4">
              <Link
                href={withSiteQuery("/my-contributions")}
                className="pointer-events-auto inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-full border border-gold/40 bg-background px-3 py-1 text-xs font-medium text-primary shadow-sm transition-colors hover:bg-secondary/70 sm:text-sm"
              >
                <Clock3 className="h-3.5 w-3.5 shrink-0" />
                <span className="text-center">
                  {userData.pendingContributionsCount} pending approval
                </span>
              </Link>
            </div>
          )}
          <div className="flex items-center gap-1">
            {hasSiteContext && (
              <ShareDropdown
                url=""
                title={brandLabel}
                description={siteName ? `Visit the memorial site for ${brandLabel}` : undefined}
                useCurrentOrigin
                variant="ghost"
                buttonClassName="h-9 w-9 text-muted-foreground hover:text-primary"
                iconClassName="h-4 w-4"
              />
            )}
          <Sheet open={isOpen} onOpenChange={setIsOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Open menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72 gap-0 px-5 pb-10 pt-14">
              <SheetTitle className="sr-only">Site menu</SheetTitle>
              <div className="flex flex-col gap-0.5">
                <NavLinks />
                <GoldFlourish className="my-5 w-full shrink-0" />
                {userData ? (
                  <div className="flex flex-col gap-0.5">
                    <p className="pb-1 pl-[calc(1rem+2px)] pr-4 pt-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Account
                    </p>
                    <Link
                      href={withSiteQuery("/my-contributions")}
                      onClick={closeMenu}
                      className={`${navItemBase} ${navItemInactive}`}
                    >
                      My Contributions
                    </Link>
                    <button
                      type="button"
                      onClick={handleToggleEmailNotifications}
                      disabled={isPending}
                      className={`${navItemBase} flex w-full items-center gap-2 text-left ${navItemInactive} ${isPending ? "opacity-50" : ""}`}
                    >
                      {emailNotifications ? (
                        <>
                          <Bell className="h-4 w-4 shrink-0" />
                          <span className="whitespace-nowrap text-base">Email Notifications</span>
                          <span className="ml-auto rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                            On
                          </span>
                        </>
                      ) : (
                        <>
                          <BellOff className="h-4 w-4 shrink-0" />
                          <span className="whitespace-nowrap text-base">Email Notifications</span>
                          <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                            Off
                          </span>
                        </>
                      )}
                    </button>
                    {userData.canManageAnyMemorial && (
                      <Link
                        href={withSiteQuery("/admin")}
                        onClick={closeMenu}
                        className={`${navItemBase} flex items-center gap-2 ${navItemInactive}`}
                      >
                        <Settings className="h-4 w-4 shrink-0" />
                        Memorial Admin
                      </Link>
                    )}
                    {userData.canManagePlatform && (
                      <Link
                        href="/platform-admin"
                        onClick={closeMenu}
                        className={`${navItemBase} flex items-center gap-2 ${navItemInactive}`}
                      >
                        <Settings className="h-4 w-4 shrink-0" />
                        Platform Admin
                      </Link>
                    )}
                    <FeedbackDialog
                      onOpenChange={(open) => { if (!open) closeMenu() }}
                      trigger={
                        <button
                          type="button"
                          className={`${navItemBase} flex w-full items-center gap-2 text-left ${navItemInactive}`}
                        >
                          <MessageSquarePlus className="h-4 w-4 shrink-0" />
                          Send Feedback
                        </button>
                      }
                    />
                    <button
                      type="button"
                      onClick={() => {
                        handleSignOut()
                        closeMenu()
                      }}
                      className={`${navItemBase} flex w-full items-center gap-2 text-left text-destructive hover:bg-destructive/10`}
                    >
                      <LogOut className="h-4 w-4 shrink-0" />
                      Sign Out
                    </button>
                    <div className="mt-1 border-l-2 border-transparent px-4 py-2 text-sm text-muted-foreground">
                      <p className="font-medium text-foreground">{userData.fullName || "No name set"}</p>
                      <p className="break-all">{userData.email || "No email"}</p>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-0.5">
                    <p className="pb-1 pl-[calc(1rem+2px)] pr-4 pt-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Account
                    </p>
                    <Link
                      href={withSiteQuery("/auth/login")}
                      onClick={closeMenu}
                      className={`${navItemBase} ${navItemInactive}`}
                    >
                      Sign In
                    </Link>
                    <FeedbackDialog
                      onOpenChange={(open) => { if (!open) closeMenu() }}
                      trigger={
                        <button
                          type="button"
                          className={`${navItemBase} flex w-full items-center gap-2 text-left ${navItemInactive}`}
                        >
                          <MessageSquarePlus className="h-4 w-4 shrink-0" />
                          Send Feedback
                        </button>
                      }
                    />
                  </div>
                )}
              </div>
            </SheetContent>
          </Sheet>
          </div>
        </div>
      </div>
      <GoldFlourish />
    </header>
  )
}
