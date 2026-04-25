"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"
import {
  LayoutDashboard,
  ClipboardCheck,
  Clock,
  Users,
  UserX,
  WandSparkles,
  BarChart3,
  LogOut,
  Home,
  Menu,
  MessageSquarePlus,
  FileText,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { useEffect, useState } from "react"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"

const APPROVALS_PATHS = ["/admin/moderation", "/admin/moderation/accounts", "/admin/media", "/admin/messages", "/admin/comments"]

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
  { name: "Approvals", href: "/admin/moderation", icon: ClipboardCheck, matchPaths: APPROVALS_PATHS },
  { name: "Account Moderation", href: "/admin/moderation/accounts", icon: UserX },
  { name: "Timeline", href: "/admin/timeline", icon: Clock },
  { name: "Users", href: "/admin/users", icon: Users },
  { name: "Analytics", href: "/admin/analytics", icon: BarChart3 },
  { name: "Media Reporting", href: "/admin/reporting/media", icon: BarChart3 },
  { name: "Logs", href: "/admin/logs", icon: FileText },
  { name: "Feedback", href: "/admin/feedback", icon: MessageSquarePlus },
]

function NavLinks({ onClose }: { onClose?: () => void }) {
  const pathname = usePathname()
  const supabase = createClient()
  const [siteSlug, setSiteSlug] = useState<string | null>(null)

  useEffect(() => {
    if (typeof window === "undefined") return
    const params = new URLSearchParams(window.location.search)
    setSiteSlug(params.get("site"))
  }, [pathname])

  const withSiteQuery = (href: string) =>
    siteSlug ? `${href}${href.includes("?") ? "&" : "?"}site=${encodeURIComponent(siteSlug)}` : href

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    window.location.href = "/"
  }

  return (
    <div className="flex h-full flex-col">
      <div className="p-4 border-b border-border">
        <h2 className="font-semibold text-primary">Admin Panel</h2>
        <p className="text-xs text-muted-foreground">Our Echoes Platform</p>
      </div>
      
      <nav className="p-2">
        {navigation.map((item) => {
          const isActive = item.matchPaths
            ? item.matchPaths.includes(pathname)
            : pathname === item.href || (item.href !== "/admin" && pathname.startsWith(item.href))
          
          return (
            <Link
              key={item.name}
              href={withSiteQuery(item.href)}
              onClick={onClose}
              className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              )}
            >
              <item.icon className="w-4 h-4" />
              {item.name}
            </Link>
          )
        })}
      </nav>
      
      <div className="p-2 border-t border-border">
        <Link
          href={withSiteQuery("/")}
          onClick={onClose}
          className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
        >
          <Home className="w-4 h-4" />
          Back to Site
        </Link>
        <button
          onClick={handleSignOut}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-destructive hover:bg-destructive/10 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>
    </div>
  )
}

export function AdminSidebar() {
  const [open, setOpen] = useState(false)

  return (
    <>
      {/* Mobile menu button */}
      <div className="fixed top-6 left-5 z-50 md:hidden">
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="icon">
              <Menu className="h-5 w-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-64 p-0">
            <SheetTitle className="sr-only">Admin navigation menu</SheetTitle>
            <NavLinks onClose={() => setOpen(false)} />
          </SheetContent>
        </Sheet>
      </div>

      {/* Desktop sidebar */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen w-64 shrink-0 flex-col bg-card border-r border-border">
        <NavLinks />
      </aside>
    </>
  )
}
