"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useState, useEffect, useTransition } from "react"
import {
  Menu,
  Settings,
  LogOut,
  MessageSquarePlus,
  Clock3,
  Bell,
  BellOff,
  ChevronDown,
  Heart,
  Plus,
  UserRound,
  BookOpen,
  ShieldCheck,
  ExternalLink,
} from "lucide-react"
import { ShareDropdown } from "@/components/sharing/share-dropdown"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { FeedbackDialog } from "@/components/feedback/feedback-dialog"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { createClient } from "@/lib/supabase/client"
import { logClientAuthEvent } from "@/lib/auth/log-auth-event"
import { GoldFlourish } from "@/components/gold-flourish"
import { EchoesMark } from "@/components/branding/echoes-mark"
import { toggleEmailNotifications } from "@/app/actions/settings"
import type { MemorialRole } from "@/lib/authz/roles"
import { cn } from "@/lib/utils"
import { toast } from "sonner"

export type AccessibleMemorialItem = {
  slug: string
  name: string
  role: MemorialRole
}

export type HeaderUserData = {
  id: string
  email: string | null
  canManagePlatform: boolean
  canManageAnyMemorial: boolean
  fullName: string | null
  emailNotifications: boolean
  pendingContributionsCount: number
  accessibleMemorials: AccessibleMemorialItem[]
}

interface HeaderClientProps {
  initialUserData: HeaderUserData | null
  initialSiteSlug?: string | null
  initialSiteName?: string | null
  initialPersonName?: string | null
  initialKnownAs?: string | null
}

function buildTenantHref(slug: string, path = "/"): string {
  const cleanPath = path.startsWith("/") ? path : `/${path}`
  if (typeof window === "undefined") {
    return `https://${slug}.ourechoes.org${cleanPath}`
  }
  const host = window.location.host
  const isLocalhost = /(^|\.)localhost(:\d+)?$/i.test(host)
  if (isLocalhost) {
    const port = window.location.port || "3000"
    return `http://${slug}.localhost:${port}${cleanPath}`
  }
  return `https://${slug}.ourechoes.org${cleanPath}`
}

function roleDisplayLabel(role: MemorialRole): string {
  return role === "memorial_admin" ? "Memorial Admin" : "Contributor"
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
  const [emailNotifications, setEmailNotifications] = useState(
    initialUserData?.emailNotifications ?? true,
  )
  const [siteSlug, setSiteSlug] = useState<string | null>(initialSiteSlug)
  const [siteName, setSiteName] = useState<string | null>(initialSiteName)
  const [personName, setPersonName] = useState<string | null>(initialPersonName)
  const [knownAs, setKnownAs] = useState<string | null>(initialKnownAs)
  const [isTenantHost, setIsTenantHost] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [supabase] = useState(() => createClient())
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    setUserData(initialUserData)
    if (initialUserData) {
      setEmailNotifications(initialUserData.emailNotifications)
    }
  }, [initialUserData])

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        setUserData(null)
      } else if (event === "SIGNED_IN" && !userData && session?.user) {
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
    const previousValue = emailNotifications
    setEmailNotifications(!previousValue)

    startTransition(async () => {
      const result = await toggleEmailNotifications()
      if (result.success) {
        toast.success(
          result.enabled ? "Email notifications enabled" : "Email notifications disabled",
        )
      } else {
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

  const memorialNavigation = [
    { name: "Home", href: "/" },
    { name: "Gallery", href: "/gallery" },
    { name: "Messages", href: "/messages" },
    { name: "Timeline", href: "/timeline" },
    { name: aboutLabel, href: "/about" },
  ]

  const platformDesktopNavigation = [
    { name: "How It Works", href: "/#how-it-works" },
    { name: "Example Memorial", href: "/#example" },
    { name: "Our Story", href: "/our-story" },
    { name: "Support", href: "/support" },
  ]

  const mobileNavigation = hasSiteContext
    ? memorialNavigation
    : [
        { name: "Home", href: "/" },
        { name: "How It Works", href: "/#how-it-works" },
        { name: "Example Memorial", href: "/#example" },
        { name: "For Services", href: "/for-services" },
        { name: "Our Story", href: "/our-story" },
        { name: "Support", href: "/support" },
      ]

  const withSiteQuery = (href: string) => {
    if (!siteSlug) return href
    if (isTenantHost) return href
    if (href.startsWith("/#")) return href
    return `${href}${href.includes("?") ? "&" : "?"}site=${encodeURIComponent(siteSlug)}`
  }

  const accessibleMemorials = userData?.accessibleMemorials ?? []
  const currentSiteRole = siteSlug
    ? accessibleMemorials.find((m) => m.slug === siteSlug)?.role ?? null
    : null
  const canManageCurrentMemorial =
    Boolean(userData?.canManagePlatform)
    || currentSiteRole === "memorial_admin"
    || Boolean(userData?.canManageAnyMemorial && !currentSiteRole)

  const navItemBase =
    "block rounded-md border-l-2 border-transparent py-2.5 pl-4 pr-4 text-base font-medium transition-colors"
  const navItemInactive = "text-muted-foreground hover:bg-muted/50 hover:text-primary"
  const navItemActive = "border-gold bg-primary/5 text-primary"

  return (
    <header className="sticky top-0 z-50 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85 relative">
      <div className="container mx-auto px-4">
        <div className="flex h-16 w-full items-center justify-between gap-4">
          {/* Brand Mark */}
          <Link
            href={withSiteQuery("/")}
            className={cn(
              "inline-flex min-w-0 items-center gap-2.5 text-lg font-medium text-primary hover:text-primary/80 transition-colors",
              !hasSiteContext && "shrink-0",
            )}
          >
            <EchoesMark size={22} plain className="shrink-0 text-primary/80" />
            <span
              className={cn(
                "truncate",
                hasSiteContext
                  ? "font-serif text-xl font-medium tracking-tight"
                  : "font-serif text-xl font-semibold tracking-tight",
              )}
            >
              {hasSiteContext ? brandLabel : "OurEchoes.org"}
            </span>
          </Link>

          {/* Inline Desktop Navigation */}
          <nav
            aria-label="Primary"
            className="hidden lg:flex items-center gap-1 xl:gap-2"
          >
            {(hasSiteContext ? memorialNavigation : platformDesktopNavigation).map((item) => {
              const isHashLink = item.href.includes("#")
              const isActive = !isHashLink && pathname === item.href
              return (
                <Link
                  key={item.name}
                  href={hasSiteContext ? withSiteQuery(item.href) : item.href}
                  className={cn(
                    "relative whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                    isActive
                      ? "text-primary after:absolute after:inset-x-3 after:bottom-0.5 after:h-[1.5px] after:rounded-full after:bg-gold"
                      : "text-muted-foreground hover:text-primary",
                  )}
                >
                  {item.name}
                </Link>
              )
            })}
          </nav>

          {/* Desktop Right Actions + Mobile Trigger */}
          <div className="flex items-center gap-2">
            {hasSiteContext ? (
              <>
                <div className="hidden lg:flex items-center gap-2">
                  {userData && userData.pendingContributionsCount > 0 && (
                    <Link
                      href={withSiteQuery("/my-contributions")}
                      className="inline-flex items-center gap-1.5 rounded-full border border-gold/35 bg-card px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:bg-secondary/70"
                    >
                      <Clock3 className="h-3.5 w-3.5 shrink-0 text-gold-dark" />
                      <span>{userData.pendingContributionsCount} pending</span>
                    </Link>
                  )}

                  <Button
                    asChild
                    size="sm"
                    className="rounded-full bg-primary px-4 text-primary-foreground shadow-xs hover:bg-primary/90"
                  >
                    <Link href={withSiteQuery("/contribute")}>
                      <Heart className="mr-1.5 h-3.5 w-3.5" />
                      Share a Memory
                    </Link>
                  </Button>

                  <ShareDropdown
                    url=""
                    title={brandLabel}
                    description={`Visit the memorial space for ${brandLabel}`}
                    useCurrentOrigin
                    variant="ghost"
                    buttonClassName="h-9 w-9 text-muted-foreground hover:text-primary"
                    iconClassName="h-4 w-4"
                  />

                  {userData ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-9 gap-1.5 rounded-full border-gold/30 bg-card/80 px-3 text-xs font-medium text-foreground"
                        >
                          <UserRound className="h-3.5 w-3.5 text-primary" />
                          <span className="max-w-[110px] truncate">
                            {userData.fullName?.split(/\s+/)[0] || "Account"}
                          </span>
                          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-60">
                        <DropdownMenuLabel className="font-normal">
                          <p className="truncate text-sm font-medium text-foreground">
                            {userData.fullName || "Signed in"}
                          </p>
                          {userData.email ? (
                            <p className="truncate text-xs text-muted-foreground">
                              {userData.email}
                            </p>
                          ) : null}
                        </DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem asChild>
                          <Link href={withSiteQuery("/my-contributions")}>
                            <BookOpen className="h-4 w-4" />
                            My Contributions
                          </Link>
                        </DropdownMenuItem>
                        {canManageCurrentMemorial && (
                          <DropdownMenuItem asChild>
                            <Link href={withSiteQuery("/admin")}>
                              <Settings className="h-4 w-4" />
                              Memorial Admin
                            </Link>
                          </DropdownMenuItem>
                        )}
                        {accessibleMemorials.length > 1 && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuLabel className="text-xs uppercase tracking-wider text-muted-foreground">
                              Switch Memorial
                            </DropdownMenuLabel>
                            {accessibleMemorials.map((m) => (
                              <DropdownMenuItem key={m.slug} asChild>
                                <a
                                  href={buildTenantHref(m.slug, "/")}
                                  className="flex items-center justify-between gap-2"
                                >
                                  <span className="truncate">{m.name}</span>
                                  <span className="shrink-0 text-[10px] text-muted-foreground">
                                    {roleDisplayLabel(m.role)}
                                  </span>
                                </a>
                              </DropdownMenuItem>
                            ))}
                          </>
                        )}
                        {userData.canManagePlatform && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem asChild>
                              <Link href="/platform-admin">
                                <ShieldCheck className="h-4 w-4" />
                                Platform Admin
                              </Link>
                            </DropdownMenuItem>
                          </>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onSelect={(e) => {
                            e.preventDefault()
                            handleToggleEmailNotifications()
                          }}
                          disabled={isPending}
                        >
                          {emailNotifications ? (
                            <Bell className="h-4 w-4" />
                          ) : (
                            <BellOff className="h-4 w-4" />
                          )}
                          <span>Email Notifications</span>
                          <span className="ml-auto text-xs text-muted-foreground">
                            {emailNotifications ? "On" : "Off"}
                          </span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => {
                            setFeedbackOpen(true)
                          }}
                        >
                          <MessageSquarePlus className="h-4 w-4" />
                          Send Feedback
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onSelect={handleSignOut}>
                          <LogOut className="h-4 w-4" />
                          Sign Out
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : (
                    <Link
                      href={withSiteQuery("/auth/login")}
                      className="px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
                    >
                      Sign In
                    </Link>
                  )}
                </div>

                {/* Mobile quick share button */}
                <div className="flex md:hidden items-center">
                  <ShareDropdown
                    url=""
                    title={brandLabel}
                    description={`Visit the memorial space for ${brandLabel}`}
                    useCurrentOrigin
                    variant="ghost"
                    buttonClassName="h-9 w-9 text-muted-foreground hover:text-primary"
                    iconClassName="h-4 w-4"
                  />
                </div>
              </>
            ) : (
              <div className="hidden lg:flex items-center gap-2.5">
                {userData ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-9 gap-1.5 rounded-full border-gold/30 bg-card/90 px-3.5 text-xs font-medium text-foreground"
                      >
                        <span>
                          {accessibleMemorials.length > 0
                            ? "My Memorials"
                            : userData.fullName?.split(/\s+/)[0] || "Account"}
                        </span>
                        {accessibleMemorials.length > 0 && (
                          <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary/12 px-1 text-[10px] font-semibold text-primary">
                            {accessibleMemorials.length}
                          </span>
                        )}
                        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-68">
                      <DropdownMenuLabel className="font-normal">
                        <p className="truncate text-sm font-medium text-foreground">
                          {userData.fullName || "Signed in"}
                        </p>
                        {userData.email ? (
                          <p className="truncate text-xs text-muted-foreground">
                            {userData.email}
                          </p>
                        ) : null}
                      </DropdownMenuLabel>
                      {accessibleMemorials.length > 0 && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-muted-foreground">
                            Your Memorial Spaces
                          </DropdownMenuLabel>
                          {accessibleMemorials.map((m) => (
                            <div key={m.slug} className="px-1 py-0.5">
                              <DropdownMenuItem asChild>
                                <a
                                  href={buildTenantHref(m.slug, "/")}
                                  className="flex items-center justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-medium text-foreground">
                                      {m.name}
                                    </p>
                                    <p className="text-[11px] text-muted-foreground">
                                      {roleDisplayLabel(m.role)}
                                    </p>
                                  </div>
                                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                </a>
                              </DropdownMenuItem>
                              {m.role === "memorial_admin" && (
                                <a
                                  href={buildTenantHref(m.slug, "/admin/site-setup")}
                                  className="block px-2 pb-1 text-[11px] font-medium text-primary hover:underline"
                                >
                                  Open Memorial Setup &rarr;
                                </a>
                              )}
                            </div>
                          ))}
                        </>
                      )}
                      {userData.canManagePlatform && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem asChild>
                            <Link href="/platform-admin">
                              <ShieldCheck className="h-4 w-4" />
                              Platform Admin
                            </Link>
                          </DropdownMenuItem>
                        </>
                      )}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onSelect={() => {
                          setFeedbackOpen(true)
                        }}
                      >
                        <MessageSquarePlus className="h-4 w-4" />
                        Send Feedback
                      </DropdownMenuItem>
                      <DropdownMenuItem variant="destructive" onSelect={handleSignOut}>
                        <LogOut className="h-4 w-4" />
                        Sign Out
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                  <Link
                    href="/auth/login"
                    className="whitespace-nowrap px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
                  >
                    Sign In
                  </Link>
                )}

                <Button
                  asChild
                  size="sm"
                  className="rounded-full bg-primary px-4 text-primary-foreground shadow-xs hover:bg-primary/90"
                >
                  <Link href="/create">
                    <Plus className="mr-1 h-3.5 w-3.5" />
                    Create a Memorial
                  </Link>
                </Button>
              </div>
            )}

            {/* Mobile Drawer */}
            <div className="lg:hidden">
              <Sheet open={isOpen} onOpenChange={setIsOpen}>
                <SheetTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label="Open menu">
                    <Menu className="h-5 w-5" />
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="w-76 gap-0 overflow-y-auto px-5 pb-10 pt-14">
                  <SheetTitle className="sr-only">Site menu</SheetTitle>
                  <div className="flex flex-col gap-1">
                    {hasSiteContext ? (
                      <Button asChild className="mb-3 w-full rounded-full bg-primary hover:bg-primary/90">
                        <Link href={withSiteQuery("/contribute")} onClick={closeMenu}>
                          <Heart className="mr-2 h-4 w-4" />
                          Share a Memory
                        </Link>
                      </Button>
                    ) : (
                      <Button asChild className="mb-3 w-full rounded-full bg-primary hover:bg-primary/90">
                        <Link href="/create" onClick={closeMenu}>
                          <Plus className="mr-2 h-4 w-4" />
                          Create a Memorial
                        </Link>
                      </Button>
                    )}

                    {mobileNavigation.map((item) => {
                      const isActive = pathname === item.href
                      return (
                        <Link
                          key={item.name}
                          href={hasSiteContext ? withSiteQuery(item.href) : item.href}
                          onClick={closeMenu}
                          className={`${navItemBase} ${isActive ? navItemActive : navItemInactive}`}
                        >
                          {item.name}
                        </Link>
                      )
                    })}

                    {accessibleMemorials.length > 0 && (
                      <>
                        <GoldFlourish className="my-4 w-full shrink-0" />
                        <p className="pb-1 pl-[calc(1rem+2px)] pr-4 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                          My Memorials
                        </p>
                        {accessibleMemorials.map((m) => (
                          <a
                            key={m.slug}
                            href={buildTenantHref(m.slug, "/")}
                            onClick={closeMenu}
                            className={`${navItemBase} ${navItemInactive} flex items-center justify-between gap-2`}
                          >
                            <span className="truncate text-sm">{m.name}</span>
                            <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground">
                              {roleDisplayLabel(m.role)}
                            </span>
                          </a>
                        ))}
                      </>
                    )}

                    <GoldFlourish className="my-4 w-full shrink-0" />

                    {userData ? (
                      <div className="flex flex-col gap-0.5">
                        <p className="pb-1 pl-[calc(1rem+2px)] pr-4 pt-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                          Account
                        </p>
                        {hasSiteContext && (
                          <Link
                            href={withSiteQuery("/my-contributions")}
                            onClick={closeMenu}
                            className={`${navItemBase} ${navItemInactive}`}
                          >
                            My Contributions
                            {userData.pendingContributionsCount > 0 && (
                              <span className="ml-2 rounded-full bg-secondary px-2 py-0.5 text-xs text-primary">
                                {userData.pendingContributionsCount} pending
                              </span>
                            )}
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={handleToggleEmailNotifications}
                          disabled={isPending}
                          className={`${navItemBase} flex w-full items-center gap-2 text-left ${navItemInactive} ${isPending ? "opacity-50" : ""}`}
                        >
                          {emailNotifications ? (
                            <>
                              <Bell className="h-4 w-4 shrink-0" />
                              <span className="whitespace-nowrap text-sm">Email Notifications</span>
                              <span className="ml-auto rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                                On
                              </span>
                            </>
                          ) : (
                            <>
                              <BellOff className="h-4 w-4 shrink-0" />
                              <span className="whitespace-nowrap text-sm">Email Notifications</span>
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
                            <ShieldCheck className="h-4 w-4 shrink-0" />
                            Platform Admin
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            closeMenu()
                            setFeedbackOpen(true)
                          }}
                          className={`${navItemBase} flex w-full items-center gap-2 text-left ${navItemInactive}`}
                        >
                          <MessageSquarePlus className="h-4 w-4 shrink-0" />
                          Send Feedback
                        </button>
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
                        <div className="mt-2 border-l-2 border-transparent px-4 py-2 text-xs text-muted-foreground">
                          <p className="font-medium text-foreground">
                            {userData.fullName || "No name set"}
                          </p>
                          <p className="break-all">{userData.email || "No email"}</p>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-0.5">
                        <p className="pb-1 pl-[calc(1rem+2px)] pr-4 pt-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                          Account
                        </p>
                        <Link
                          href={withSiteQuery("/auth/login")}
                          onClick={closeMenu}
                          className={`${navItemBase} ${navItemInactive}`}
                        >
                          Sign In
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            closeMenu()
                            setFeedbackOpen(true)
                          }}
                          className={`${navItemBase} flex w-full items-center gap-2 text-left ${navItemInactive}`}
                        >
                          <MessageSquarePlus className="h-4 w-4 shrink-0" />
                          Send Feedback
                        </button>
                      </div>
                    )}
                  </div>
                </SheetContent>
              </Sheet>
            </div>
          </div>
        </div>
      </div>

      <FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} />
      <GoldFlourish />
    </header>
  )
}
