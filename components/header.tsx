"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState, useEffect, useTransition } from "react"
import { Menu, Settings, LogOut, MessageSquarePlus, Clock3, Bell, BellOff } from "lucide-react"
import { Button } from "@/components/ui/button"
import { FeedbackDialog } from "@/components/feedback/feedback-dialog"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { createClient } from "@/lib/supabase/client"
import { GoldFlourish } from "@/components/gold-flourish"
import { toggleEmailNotifications } from "@/app/actions/settings"
import { toast } from "sonner"
import type { User as SupabaseUser } from "@supabase/supabase-js"

const navigation = [
  { name: "Home", href: "/" },
  { name: "Gallery", href: "/gallery" },
  { name: "Messages", href: "/messages" },
  { name: "Timeline", href: "/timeline" },
  { name: "About Peter", href: "/about" },
]

export function Header() {
  const pathname = usePathname()
  const [user, setUser] = useState<SupabaseUser | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [profileName, setProfileName] = useState<string | null>(null)
  const [pendingContributionsCount, setPendingContributionsCount] = useState(0)
  const [emailNotifications, setEmailNotifications] = useState(true)
  const [isOpen, setIsOpen] = useState(false)
  const [supabase] = useState(() => createClient())
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    const loadUserState = async (authUser: SupabaseUser | null) => {
      setUser(authUser)
      if (!authUser) {
        setIsAdmin(false)
        setProfileName(null)
        setPendingContributionsCount(0)
        setEmailNotifications(true)
        return
      }

      const [profileResult, pendingMediaResult, pendingMessagesResult] = await Promise.all([
        supabase
          .from("profiles")
          .select("is_admin, full_name, email_notifications")
          .eq("id", authUser.id)
          .single(),
        supabase
          .from("media")
          .select("id", { count: "exact", head: true })
          .eq("user_id", authUser.id)
          .eq("status", "pending"),
        supabase
          .from("messages")
          .select("id", { count: "exact", head: true })
          .eq("user_id", authUser.id)
          .eq("status", "pending"),
      ])

      setIsAdmin(profileResult.data?.is_admin === true)
      setProfileName(profileResult.data?.full_name ?? null)
      setEmailNotifications(profileResult.data?.email_notifications ?? true)
      setPendingContributionsCount(
        (pendingMediaResult.count ?? 0) + (pendingMessagesResult.count ?? 0)
      )
    }

    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      await loadUserState(user)
    }
    getUser()

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      loadUserState(session?.user ?? null)
    })

    return () => subscription.unsubscribe()
  }, [supabase])

  const handleSignOut = async () => {
    await supabase.auth.signOut()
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
            href={item.href}
            onClick={closeMenu}
            className={`${navItemBase} ${isActive ? navItemActive : navItemInactive}`}
          >
            {item.name}
          </Link>
        )
      })}
    </>
  )

  const isHomePage = pathname === "/"

  return (
    <header className="sticky top-0 z-50 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 relative">
      <div className="container mx-auto px-4">
        <div className="relative flex h-16 w-full items-center justify-between">
          {/* Site title - shown on all pages except home */}
          {isHomePage ? (
            <div />
          ) : (
            <Link href="/" className="text-lg font-semibold text-primary hover:text-primary/80 transition-colors">
              Peter Nelson
            </Link>
          )}
          {user && pendingContributionsCount > 0 && (
            <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 px-4">
              <Link
                href="/my-contributions"
                className="pointer-events-auto inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-full border border-gold/40 bg-background px-3 py-1 text-xs font-medium text-primary shadow-sm transition-colors hover:bg-secondary/70 sm:text-sm"
              >
                <Clock3 className="h-3.5 w-3.5 shrink-0" />
                <span className="text-center">
                  {pendingContributionsCount} pending approval
                </span>
              </Link>
            </div>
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
                {user ? (
                  <div className="flex flex-col gap-0.5">
                    <p className="pb-1 pl-[calc(1rem+2px)] pr-4 pt-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Account
                    </p>
                    <Link
                      href="/my-contributions"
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
                    {isAdmin && (
                      <Link
                        href="/admin"
                        onClick={closeMenu}
                        className={`${navItemBase} flex items-center gap-2 ${navItemInactive}`}
                      >
                        <Settings className="h-4 w-4 shrink-0" />
                        Admin Panel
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
                      <p className="font-medium text-foreground">{profileName || "No name set"}</p>
                      <p className="break-all">{user.email || "No email"}</p>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-0.5">
                    <p className="pb-1 pl-[calc(1rem+2px)] pr-4 pt-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Account
                    </p>
                    <Link
                      href="/auth/login"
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
      <GoldFlourish />
    </header>
  )
}
