"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import {
  AlertTriangle,
  ClipboardCheck,
  Clock,
  Eye,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings2,
  Users,
  WandSparkles,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { createClient } from "@/lib/supabase/client"
import { logClientAuthEvent } from "@/lib/auth/log-auth-event"
import { enterVisitorPreviewAction } from "@/app/admin/actions/preview-visitor"
import { cn } from "@/lib/utils"
import { EchoesMark } from "@/components/branding/echoes-mark"

const APPROVALS_PATHS = [
  "/admin/moderation",
  "/admin/media",
  "/admin/messages",
  "/admin/comments",
]

type NavIcon = typeof LayoutDashboard

type NavItem = {
  name: string
  href: string
  icon: NavIcon
  /** When set, item is active if pathname is one of these (e.g. Approvals + tab routes). */
  matchPaths?: string[]
}

const navigation: NavItem[] = [
  { name: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { name: "Memorial Setup", href: "/admin/site-setup", icon: WandSparkles },
  { name: "Site Settings", href: "/admin/site-settings", icon: Settings2 },
  { name: "Approvals", href: "/admin/moderation", icon: ClipboardCheck, matchPaths: APPROVALS_PATHS },
  { name: "Timeline", href: "/admin/timeline", icon: Clock },
  { name: "Members", href: "/admin/members", icon: Users },
  { name: "Danger zone", href: "/admin/danger-zone", icon: AlertTriangle },
]

export type AdminSidebarUser = {
  name: string | null
  email: string | null
  /** Memorial-scoped role on the active site (best label to show). */
  memorialRole: "memorial_admin" | "contributor" | null
  /** True when this user also has platform management role. */
  isPlatformManager: boolean
}

export type AdminSidebarProps = {
  isPlatformManager: boolean
  /** Tenant slug resolved from the current request host, when applicable. */
  tenantHostSlug: string | null
  /**
   * User-facing memorial name for the active tenant (resolved server-side from
   * `site_settings.memorial_name`, with fallbacks). Drives the "Active site"
   * label in the sidebar.
   */
  activeMemorialName: string | null
  user: AdminSidebarUser
}

function NavLinks({
  isPlatformManager,
  tenantHostSlug,
  activeMemorialName,
  user,
  onClose,
}: AdminSidebarProps & { onClose?: () => void }) {
  const pathname = usePathname()
  const supabase = useMemo(() => createClient(), [])
  const [querySiteSlug, setQuerySiteSlug] = useState<string | null>(null)

  useEffect(() => {
    if (typeof window === "undefined") return
    const params = new URLSearchParams(window.location.search)
    setQuerySiteSlug(params.get("site"))
  }, [pathname])

  // Tenant host wins (host-based resolution); query param is local-dev fallback.
  const effectiveSlug = tenantHostSlug ?? querySiteSlug

  const withSiteQuery = (href: string) => {
    if (tenantHostSlug) return href
    if (!effectiveSlug) return href
    const sep = href.includes("?") ? "&" : "?"
    return `${href}${sep}site=${encodeURIComponent(effectiveSlug)}`
  }

  const handleSignOut = async () => {
    // Log BEFORE clearing the session so the API can identify the user
    // from the still-present auth cookie.
    await logClientAuthEvent("user_logout", { stage: "admin_sidebar" })
    await supabase.auth.signOut()
    window.location.href = "/"
  }

  const visibleNavigation = navigation

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border p-4">
        <div className="flex items-center gap-2">
          <EchoesMark size={20} plain className="shrink-0 text-primary/80" />
          <h2 className="font-semibold text-primary">Memorial Admin</h2>
        </div>
        <p className="ml-7 text-xs text-muted-foreground">OurEchoes.org</p>
        <div className="mt-3 rounded-md bg-secondary/40 px-2.5 py-2">
          <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Signed in as
          </p>
          {user.name ? (
            <p className="truncate text-sm font-medium text-foreground">{user.name}</p>
          ) : null}
          {user.email ? (
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          ) : null}
          <p className="mt-1 text-[10px] uppercase tracking-wide text-primary/80">
            {user.memorialRole === "memorial_admin"
              ? "Memorial Admin"
              : user.memorialRole === "contributor"
                ? "Contributor"
                : user.isPlatformManager
                  ? "Platform Admin (viewing site)"
                  : "Visitor"}
          </p>
        </div>
      </div>

      {effectiveSlug ? (
        <div className="border-b border-border p-3 text-xs">
          <p className="font-medium uppercase tracking-wide text-muted-foreground">Active memorial</p>
          {activeMemorialName ? (
            <p className="mt-0.5 truncate text-sm font-medium text-foreground">
              {activeMemorialName}
            </p>
          ) : null}
          <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
            {effectiveSlug}.OurEchoes.org
          </p>
          {!tenantHostSlug ? (
            <p className="mt-0.5 text-[11px] text-muted-foreground">via ?site= (local dev)</p>
          ) : null}
        </div>
      ) : null}

      <nav className="p-2">
        {visibleNavigation.map((item) => {
          const isActive = item.matchPaths
            ? item.matchPaths.includes(pathname)
            : pathname === item.href
              || (item.href !== "/admin" && pathname.startsWith(item.href))

          return (
            <Link
              key={item.name}
              href={withSiteQuery(item.href)}
              onClick={onClose}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground",
              )}
            >
              <item.icon className="h-4 w-4" />
              {item.name}
            </Link>
          )
        })}
      </nav>

      <div className="border-t border-border p-2">
        {effectiveSlug ? (
          <form action={enterVisitorPreviewAction.bind(null, effectiveSlug)}>
            <button
              type="submit"
              onClick={onClose}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <Eye className="h-4 w-4" />
              Preview as Visitor
            </button>
          </form>
        ) : null}
        <Link
          href={withSiteQuery("/")}
          onClick={onClose}
          className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <Home className="h-4 w-4" />
          Back to Site
        </Link>
        <button
          onClick={handleSignOut}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>
  )
}

export function AdminSidebar(props: AdminSidebarProps) {
  const [open, setOpen] = useState(false)

  return (
    <>
      {/* Mobile menu button */}
      <div className="fixed left-5 top-6 z-50 md:hidden">
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="icon">
              <Menu className="h-5 w-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-64 p-0">
            <SheetTitle className="sr-only">Admin navigation menu</SheetTitle>
            <NavLinks {...props} onClose={() => setOpen(false)} />
          </SheetContent>
        </Sheet>
      </div>

      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-card md:sticky md:top-0 md:flex md:h-screen">
        <NavLinks {...props} />
      </aside>
    </>
  )
}
