"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useMemo, useState } from "react"
import {
  BarChart3,
  Building2,
  FileText,
  Flag,
  Globe,
  HandCoins,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  ScrollText,
  UserCog,
  UserX,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { createClient } from "@/lib/supabase/client"
import { logClientAuthEvent } from "@/lib/auth/log-auth-event"
import { cn } from "@/lib/utils"
import { EchoesMark } from "@/components/branding/echoes-mark"
import { formatBuildBadge } from "@/lib/version/build-info.mjs"

type NavItem = {
  name: string
  href: string
  icon: typeof LayoutDashboard
  matchPaths?: string[]
}

const navigation: NavItem[] = [
  { name: "Dashboard", href: "/platform-admin", icon: LayoutDashboard },
  { name: "All memorials", href: "/platform-admin/sites", icon: Building2 },
  { name: "Domains", href: "/platform-admin/domains", icon: Globe },
  {
    name: "Manage Admins",
    href: "/platform-admin/admins",
    icon: UserCog,
    matchPaths: ["/platform-admin/admins", "/platform-admin/users"],
  },
  {
    name: "Account moderation",
    href: "/platform-admin/moderation/accounts",
    icon: UserX,
  },
  {
    name: "Reports & safety",
    href: "/platform-admin/reports",
    icon: Flag,
  },
  { name: "Origin story", href: "/platform-admin/origin-story", icon: ScrollText },
  { name: "Media reporting", href: "/platform-admin/reporting/media", icon: BarChart3 },
  { name: "Analytics", href: "/platform-admin/analytics", icon: BarChart3 },
  { name: "Donations", href: "/platform-admin/donations", icon: HandCoins },
  { name: "Logs", href: "/platform-admin/logs", icon: FileText },
]

export type PlatformAdminSidebarUser = {
  name: string | null
  email: string | null
  role: "platform_owner" | "platform_admin"
}

function NavLinks({
  onClose,
  user,
}: {
  onClose?: () => void
  user: PlatformAdminSidebarUser
}) {
  const pathname = usePathname()
  const supabase = useMemo(() => createClient(), [])
  const buildBadge = useMemo(
    () =>
      formatBuildBadge({
        version: process.env.NEXT_PUBLIC_APP_VERSION,
        commitSha: process.env.NEXT_PUBLIC_GIT_COMMIT_SHA,
        deployEnv: process.env.NEXT_PUBLIC_DEPLOY_ENV,
      }),
    [],
  )

  const handleSignOut = async () => {
    await logClientAuthEvent("user_logout", { stage: "platform_admin_sidebar" })
    await supabase.auth.signOut()
    window.location.href = "/"
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border p-4">
        <div className="flex items-center gap-2">
          <EchoesMark size={20} plain className="shrink-0 text-primary/80" />
          <h2 className="font-semibold text-primary">Platform Admin</h2>
        </div>
        <p className="text-xs text-muted-foreground">OurEchoes.org</p>
        <div className="mt-3 rounded-md bg-secondary/40 px-2.5 py-2">
          <p className="text-10 font-medium uppercase tracking-wide text-muted-foreground">
            Signed in as
          </p>
          {user.name ? (
            <p className="truncate text-sm font-medium text-foreground">{user.name}</p>
          ) : null}
          {user.email ? (
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          ) : null}
          <p className="mt-1 text-10 uppercase tracking-wide text-primary/80">
            {user.role === "platform_owner" ? "Platform Owner" : "Platform Admin"}
          </p>
        </div>
      </div>

      <nav className="flex-1 p-2">
        {navigation.map((item) => {
          const isActive = item.matchPaths
            ? item.matchPaths.includes(pathname)
            : pathname === item.href
              || (item.href !== "/platform-admin" && pathname.startsWith(item.href))
          return (
            <Link
              key={item.name}
              href={item.href}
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

      <div className="mt-auto border-t border-border p-2">
        <Link
          href="/"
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

        <div
          data-testid="platform-build-badge"
          className="mt-2 flex items-center justify-between gap-2 rounded-md bg-secondary/40 px-2.5 py-1.5 font-mono text-11 text-muted-foreground"
        >
          <span className="truncate">{buildBadge.summary}</span>
          <span
            className={cn(
              "shrink-0 rounded-full px-1.5 py-0.5 text-10 font-medium uppercase tracking-wide",
              buildBadge.envLabel === "production"
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : buildBadge.envLabel === "preview"
                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  : "bg-secondary text-muted-foreground",
            )}
          >
            {buildBadge.envLabel}
          </span>
        </div>
      </div>
    </div>
  )
}

export function PlatformAdminSidebar({ user }: { user: PlatformAdminSidebarUser }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <div className="fixed left-5 top-6 z-50 md:hidden">
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="icon">
              <Menu className="h-5 w-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-64 p-0">
            <SheetTitle className="sr-only">Platform admin navigation</SheetTitle>
            <NavLinks user={user} onClose={() => setOpen(false)} />
          </SheetContent>
        </Sheet>
      </div>

      <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-card md:sticky md:top-0 md:flex md:h-screen">
        <NavLinks user={user} />
      </aside>
    </>
  )
}
