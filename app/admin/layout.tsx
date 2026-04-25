import { redirect } from "next/navigation"
import { hasPlatformManagementRole } from "@/lib/authz/memberships"
import { createClient } from "@/lib/supabase/server"
import { AdminSidebar } from "@/components/admin/admin-sidebar"

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect("/auth/login?redirect=/admin")
  }

  const canAccessAdmin = await hasPlatformManagementRole(supabase, user.id)
  if (!canAccessAdmin) {
    redirect("/")
  }

  return (
    <div className="flex min-h-screen w-full min-w-0">
      <AdminSidebar />
      <main className="flex min-h-screen min-w-0 flex-1 flex-col bg-secondary/20">
        <div className="box-border w-full min-w-0 max-w-full flex-1 px-5 py-6 pt-6 pb-12 sm:px-6 md:px-8 md:py-8 lg:px-12 xl:px-14">
          {children}
        </div>
      </main>
    </div>
  )
}
