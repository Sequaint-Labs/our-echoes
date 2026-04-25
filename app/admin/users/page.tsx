"use client"

import { useState, useEffect, useCallback, useTransition } from "react"
import { createClient } from "@/lib/supabase/client"
import { sendAdminInvitations, sendPasswordResetEmail } from "@/app/actions/invitations"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { Search, MoreHorizontal, Shield, Users, Heart, MailPlus, CheckCircle2, AlertTriangle, X, KeyRound } from "lucide-react"
import { format } from "date-fns"
import { toast } from "sonner"

type Profile = {
  id: string
  full_name: string | null
  email: string
  is_admin: boolean
  is_family: boolean
  created_at: string
  media_count?: number
  message_count?: number
}

export default function UsersPage() {
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [updatingRoleFor, setUpdatingRoleFor] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [bulkInviteEmails, setBulkInviteEmails] = useState("")
  const [inviteResults, setInviteResults] = useState<Array<{ email: string; status: string; message: string }>>([])
  const [isInviting, startInviting] = useTransition()
  const supabase = createClient()

  const fetchUsers = useCallback(async () => {
    setLoading(true)
    
    const { data: profilesData, error } = await supabase
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false })

    if (error) {
      console.error("Error fetching profiles:", error)
      setLoading(false)
      return
    }

    // Fetch counts for each user
    const profilesWithCounts = await Promise.all(
      (profilesData || []).map(async (profile) => {
        const [mediaRes, messageRes] = await Promise.all([
          supabase.from("media").select("id", { count: "exact", head: true }).eq("user_id", profile.id),
          supabase.from("messages").select("id", { count: "exact", head: true }).eq("user_id", profile.id),
        ])
        return {
          ...profile,
          media_count: mediaRes.count || 0,
          message_count: messageRes.count || 0,
        }
      })
    )

    setProfiles(profilesWithCounts)
    setLoading(false)
  }, [supabase])

  useEffect(() => {
    fetchUsers()
  }, [fetchUsers])

  const toggleAdmin = async (userId: string, currentValue: boolean) => {
    setUpdatingRoleFor(userId)
    const { data, error } = await supabase
      .from("profiles")
      .update({ is_admin: !currentValue })
      .eq("id", userId)
      .select("id")

    if (error) {
      toast.error(`Could not update admin status: ${error.message}`)
      setUpdatingRoleFor(null)
      return
    }
    if (!data || data.length === 0) {
      toast.error("Could not update admin status. No matching row was updated.")
      setUpdatingRoleFor(null)
      return
    }

    toast.success(currentValue ? "Admin role removed" : "User is now an admin")
    await fetchUsers()
    setUpdatingRoleFor(null)
  }

  const toggleFamily = async (userId: string, currentValue: boolean) => {
    setUpdatingRoleFor(userId)
    const { data, error } = await supabase
      .from("profiles")
      .update({ is_family: !currentValue })
      .eq("id", userId)
      .select("id")

    if (error) {
      toast.error(`Could not update family status: ${error.message}`)
      setUpdatingRoleFor(null)
      return
    }
    if (!data || data.length === 0) {
      toast.error("Could not update family status. No matching row was updated.")
      setUpdatingRoleFor(null)
      return
    }

    toast.success(currentValue ? "Family status removed" : "User is now a family member")
    await fetchUsers()
    setUpdatingRoleFor(null)
  }

  const filteredProfiles = profiles.filter(
    (p) =>
      p.full_name?.toLowerCase().includes(search.toLowerCase()) ||
      p.email.toLowerCase().includes(search.toLowerCase())
  )

  const adminCount = profiles.filter((p) => p.is_admin).length
  const familyCount = profiles.filter((p) => p.is_family).length
  const totalUsers = profiles.length

  const handleBulkInvite = () => {
    const value = bulkInviteEmails.trim()
    if (!value) {
      toast.error("Please enter one or more email addresses.")
      return
    }

    startInviting(async () => {
      const result = await sendAdminInvitations(value)
      setInviteResults(result.results)
      if (result.success) {
        toast.success(result.message)
        setBulkInviteEmails("")
        return
      }
      toast.error(result.message)
    })
  }

  return (
    <div className="space-y-6">
      <div className="pl-12 md:pl-0">
        <h1 className="font-serif text-3xl text-foreground">User Management</h1>
        <p className="text-muted-foreground mt-1">Manage user roles and permissions</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Administrators</CardTitle>
            <Shield className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{adminCount}</div>
            <p className="text-xs text-muted-foreground">Can moderate content and manage users</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Family Members</CardTitle>
            <Heart className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{familyCount}</div>
            <p className="text-xs text-muted-foreground">Can view family-only content</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Users</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalUsers}</div>
            <p className="text-xs text-muted-foreground">Registered accounts</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
            <MailPlus className="h-5 w-5" />
            Send Invitations
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea
            placeholder={"one@example.com\nanother@example.com\nthird@example.com"}
            value={bulkInviteEmails}
            onChange={(e) => setBulkInviteEmails(e.target.value)}
            rows={6}
          />
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              Separate emails with new lines, commas, or semicolons.
            </p>
            <Button onClick={handleBulkInvite} disabled={isInviting}>
              {isInviting ? "Sending..." : "Send Invites"}
            </Button>
          </div>

          {inviteResults.length > 0 && (
            <div className="rounded-lg border">
              <div className="border-b px-3 py-2 text-sm font-medium">Latest invitation results</div>
              <div className="max-h-56 overflow-y-auto">
                {inviteResults.map((result) => (
                  <div key={`${result.email}-${result.status}`} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{result.email}</p>
                      <p className="text-xs text-muted-foreground">{result.message}</p>
                    </div>
                    <Badge
                      variant={
                        result.status === "invited"
                          ? "default"
                          : result.status === "already_registered"
                            ? "secondary"
                            : "destructive"
                      }
                      className="shrink-0"
                    >
                      {result.status === "invited" ? (
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                      ) : result.status === "already_registered" ? (
                        <AlertTriangle className="mr-1 h-3 w-3" />
                      ) : (
                        <X className="mr-1 h-3 w-3" />
                      )}
                      {result.status.replaceAll("_", " ")}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="max-w-full">
        <CardHeader>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="min-w-0 sm:pr-4">All Users</CardTitle>
            <div className="relative w-full min-w-0 sm:w-64 sm:shrink-0">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search users..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="py-8 text-center text-muted-foreground">Loading users...</div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead className="text-center">Admin</TableHead>
                    <TableHead className="text-center">Family</TableHead>
                    <TableHead className="text-center">Contributions</TableHead>
                    <TableHead>Joined</TableHead>
                    <TableHead className="w-[50px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredProfiles.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground">
                        No users found
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredProfiles.map((profile) => (
                      <TableRow key={profile.id}>
                        <TableCell className="font-medium">{profile.full_name || "—"}</TableCell>
                        <TableCell>{profile.email}</TableCell>
                        <TableCell className="text-center">
                          {profile.is_admin ? (
                            <Badge variant="default" className="bg-primary">
                              <Shield className="h-3 w-3 mr-1" />
                              Admin
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          {profile.is_family ? (
                            <Badge variant="secondary">
                              <Heart className="h-3 w-3 mr-1" />
                              Family
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-center">
                          <span className="text-sm text-muted-foreground">
                            {(profile.media_count || 0) + (profile.message_count || 0)} items
                          </span>
                        </TableCell>
                        <TableCell>{format(new Date(profile.created_at), "MMM d, yyyy")}</TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="sm">
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                disabled={updatingRoleFor === profile.id}
                                onClick={() => toggleAdmin(profile.id, profile.is_admin)}
                              >
                                {profile.is_admin ? (
                                  <>
                                    <X className="h-4 w-4 mr-2" />
                                    Remove Admin
                                  </>
                                ) : (
                                  <>
                                    <Shield className="h-4 w-4 mr-2" />
                                    Make Admin
                                  </>
                                )}
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                disabled={updatingRoleFor === profile.id}
                                onClick={() => toggleFamily(profile.id, profile.is_family)}
                              >
                                {profile.is_family ? (
                                  <>
                                    <X className="h-4 w-4 mr-2" />
                                    Remove Family Status
                                  </>
                                ) : (
                                  <>
                                    <Heart className="h-4 w-4 mr-2" />
                                    Mark as Family
                                  </>
                                )}
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={async () => {
                                  const result = await sendPasswordResetEmail(profile.email)
                                  if (result.success) {
                                    toast.success(`Password reset email sent to ${profile.email}`)
                                  } else {
                                    toast.error(result.error || "Failed to send password reset email")
                                  }
                                }}
                              >
                                <KeyRound className="h-4 w-4 mr-2" />
                                Send Password Reset
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
