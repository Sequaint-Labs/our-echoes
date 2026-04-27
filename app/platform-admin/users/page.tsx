import { redirect } from "next/navigation"

// `/platform-admin/users` was unified with the per-site admin lifecycle into
// `/platform-admin/admins` ("Manage Admins"). Preserve the old route as a
// redirect so existing bookmarks and deep links keep working.
export const dynamic = "force-dynamic"

export default function PlatformUsersPage() {
  redirect("/platform-admin/admins")
}
