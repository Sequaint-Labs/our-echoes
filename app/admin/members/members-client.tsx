"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import {
  Ban,
  CheckCircle2,
  Heart,
  Mail,
  MailPlus,
  MoreHorizontal,
  Pencil,
  Search,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react"
import { format } from "date-fns"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  addSiteMember,
  changeSiteMemberRole,
  reinstateSiteMember,
  removeSiteMember,
  sendSiteMemberMagicLink,
  setSiteMemberFamily,
  setSiteMemberUnmoderated,
  suspendSiteMember,
  updateSiteMemberName,
  type SiteMemberRole,
} from "./actions"
import { deleteUser, previewUserDeletion } from "@/app/platform-admin/users/actions"

export type MemberContentCounts = {
  media: number
  messages: number
  comments: number
}

export type MemberRow = {
  userId: string
  fullName: string | null
  email: string | null
  role: SiteMemberRole | null
  isFamily: boolean
  isUnmoderated: boolean
  suspendedAt: string | null
  counts: MemberContentCounts
  joinedAt: string | null
  isCurrentUser: boolean
}

export type MembersClientProps = {
  siteId: string
  siteName: string
  members: MemberRow[]
  canManage: boolean
  canDeleteUser?: boolean
}

const ROLE_LABEL: Record<SiteMemberRole, string> = {
  memorial_admin: "Memorial Admin",
  contributor: "Contributor",
}

function totalContributions(c: MemberContentCounts): number {
  return c.media + c.messages + c.comments
}

function formatJoined(value: string | null): string {
  if (!value) return "—"
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return "—"
  return format(d, "MMM d, yyyy")
}

export function MembersClient({
  siteId,
  siteName,
  members,
  canManage,
  canDeleteUser = false,
}: MembersClientProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [search, setSearch] = useState("")
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteEmail, setInviteEmail] = useState("")
  const [inviteFirstName, setInviteFirstName] = useState("")
  const [inviteLastName, setInviteLastName] = useState("")
  const [inviteRole, setInviteRole] = useState<SiteMemberRole>("contributor")
  const [removeTarget, setRemoveTarget] = useState<MemberRow | null>(null)
  const [editNameTarget, setEditNameTarget] = useState<MemberRow | null>(null)
  const [editFirstName, setEditFirstName] = useState("")
  const [editLastName, setEditLastName] = useState("")
  const [deleteTarget, setDeleteTarget] = useState<MemberRow | null>(null)
  const [deleteConfirmEmail, setDeleteConfirmEmail] = useState("")

  const adminCount = members.filter((m) => m.role === "memorial_admin").length
  const contributorCount = members.filter((m) => m.role === "contributor").length
  const totalUsers = members.length

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return members
    return members.filter(
      (m) =>
        m.fullName?.toLowerCase().includes(q) ||
        m.email?.toLowerCase().includes(q) ||
        false,
    )
  }, [members, search])

  const submitInvite = () => {
    const email = inviteEmail.trim().toLowerCase()
    if (!email) {
      toast.error("Enter an email.")
      return
    }
    const fullName = [inviteFirstName.trim(), inviteLastName.trim()].filter(Boolean).join(" ")
    startTransition(async () => {
      const result = await addSiteMember({
        siteId,
        email,
        role: inviteRole,
        fullName: fullName.length ? fullName : undefined,
      })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      const targetUserId = result.targetUserId
      const wasCreated = Boolean(result.createdNewAccount || result.createdTempPassword)

      const linkRes = await sendSiteMemberMagicLink(siteId, targetUserId)
      if (!linkRes.ok) {
        toast.error(`Member added but magic link failed: ${linkRes.error}`)
      } else {
        toast.success(
          wasCreated
            ? `Member added. Magic link sent to ${linkRes.email}.`
            : `Member added. Sign-in link sent to ${linkRes.email}.`,
        )
      }

      setInviteEmail("")
      setInviteFirstName("")
      setInviteLastName("")
      setInviteOpen(false)
      router.refresh()
    })
  }

  const changeRole = (member: MemberRow, role: SiteMemberRole, label?: string) => {
    if (role === member.role) return
    startTransition(async () => {
      const result = await changeSiteMemberRole({
        siteId,
        targetUserId: member.userId,
        role,
      })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(label ?? `Role updated to ${ROLE_LABEL[role]}.`)
      router.refresh()
    })
  }

  const confirmRemove = () => {
    if (!removeTarget) return
    const target = removeTarget
    startTransition(async () => {
      const result = await removeSiteMember(siteId, target.userId)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success("Member removed.")
      setRemoveTarget(null)
      router.refresh()
    })
  }

  const openEditName = (member: MemberRow) => {
    setEditNameTarget(member)
    const parts = (member.fullName ?? "").split(" ")
    setEditFirstName(parts[0] ?? "")
    setEditLastName(parts.slice(1).join(" "))
  }

  const submitEditName = () => {
    if (!editNameTarget) return
    const target = editNameTarget
    const fullName = [editFirstName.trim(), editLastName.trim()].filter(Boolean).join(" ")
    startTransition(async () => {
      const result = await updateSiteMemberName({
        siteId,
        targetUserId: target.userId,
        fullName,
      })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success("Name updated.")
      setEditNameTarget(null)
      router.refresh()
    })
  }

  const toggleFamily = (member: MemberRow) => {
    const next = !member.isFamily
    startTransition(async () => {
      const result = await setSiteMemberFamily(siteId, member.userId, next)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      if (next) {
        toast.success(
          result.createdMembership
            ? "Marked as family. They were also added as a Contributor so the flag could be saved."
            : "Marked as family.",
        )
      } else {
        toast.success("Removed family status.")
      }
      router.refresh()
    })
  }

  const toggleUnmoderated = (member: MemberRow) => {
    const next = !member.isUnmoderated
    startTransition(async () => {
      const result = await setSiteMemberUnmoderated(siteId, member.userId, next)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      if (next) {
        toast.success(
          result.createdMembership
            ? "Marked as unmoderated. They were also added as a Contributor so the flag could be saved. Their submissions will skip the moderation queue."
            : "Marked as unmoderated. Their submissions will skip the moderation queue.",
        )
      } else {
        toast.success("Removed unmoderated status. Future submissions will be reviewed.")
      }
      router.refresh()
    })
  }

  const toggleSuspend = (member: MemberRow) => {
    const wasSuspended = member.suspendedAt !== null
    startTransition(async () => {
      const result = wasSuspended
        ? await reinstateSiteMember(siteId, member.userId)
        : await suspendSiteMember(siteId, member.userId)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      if (wasSuspended) {
        toast.success("Member reinstated.")
      } else {
        toast.success(
          result.autoCreatedMembership
            ? "Suspended. They were also added as a Contributor so the suspension could be enforced."
            : "Member suspended.",
        )
      }
      router.refresh()
    })
  }

  const openDeleteUser = (member: MemberRow) => {
    setDeleteTarget(member)
    setDeleteConfirmEmail("")
  }

  const confirmDeleteUser = () => {
    if (!deleteTarget) return
    const target = deleteTarget
    const email = (target.email ?? "").trim().toLowerCase()
    if (!email) {
      toast.error("This user has no email on file; cannot delete safely.")
      return
    }
    if (deleteConfirmEmail.trim().toLowerCase() !== email) {
      toast.error("Email confirmation does not match.")
      return
    }
    startTransition(async () => {
      // Re-check eligibility server-side; the preview surfaces last-owner / self
      // / forbidden errors before we issue the destructive call.
      const preview = await previewUserDeletion(target.userId)
      if (!preview.ok) {
        toast.error(preview.error)
        return
      }
      const result = await deleteUser({
        targetUserId: target.userId,
        confirmEmail: email,
      })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success("User account deleted.")
      setDeleteTarget(null)
      setDeleteConfirmEmail("")
      router.refresh()
    })
  }

  const sendMagicLink = (member: MemberRow) => {
    startTransition(async () => {
      const result = await sendSiteMemberMagicLink(siteId, member.userId)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(`Magic link sent to ${result.email}.`)
    })
  }

  const renderRoleBadge = (role: SiteMemberRole | null) => {
    if (role === "memorial_admin") {
      return (
        <Badge variant="default" className="bg-primary">
          <Shield className="h-3 w-3 mr-1" />
          Memorial Admin
        </Badge>
      )
    }
    return (
      <Badge variant="secondary">
        <Heart className="h-3 w-3 mr-1" />
        Contributor
      </Badge>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3 pl-12 md:pl-0">
        <div>
          <h1 className="font-serif text-2xl md:text-3xl text-foreground">Member Management</h1>
          <p className="text-muted-foreground mt-1">
            Members of{" "}
            <span className="font-medium">{siteName}</span>: admins and contributors.
          </p>
        </div>
        {canManage ? (
          <Button onClick={() => setInviteOpen(true)} className="shrink-0">
            <UserPlus className="mr-2 h-4 w-4" />
            Add member
          </Button>
        ) : null}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Memorial Admins</CardTitle>
            <Shield className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{adminCount}</div>
            <p className="text-xs text-muted-foreground">Full control of this memorial</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Contributors</CardTitle>
            <Heart className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{contributorCount}</div>
            <p className="text-xs text-muted-foreground">Can add memorial content</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">All Engaged Members</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalUsers}</div>
            <p className="text-xs text-muted-foreground">
              All admins and contributors
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="max-w-full">
        <CardHeader>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 sm:pr-4">
              <CardTitle>All members on this memorial</CardTitle>
              <CardDescription>
                Memorial Admins can promote, demote, or remove members.
              </CardDescription>
            </div>
            <div className="relative w-full min-w-0 sm:w-64 sm:shrink-0">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search members..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead className="text-center">Contributions</TableHead>
                  <TableHead>Joined</TableHead>
                  {canManage ? <TableHead className="w-[50px]" /> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={canManage ? 6 : 5} className="text-center text-muted-foreground">
                      {members.length === 0 ? "No members yet." : "No members match your search."}
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((m) => {
                    const total = totalContributions(m.counts)
                    return (
                      <TableRow key={m.userId}>
                        <TableCell className="font-medium">
                          {m.fullName ?? "—"}
                          {m.isCurrentUser ? (
                            <Badge variant="secondary" className="ml-2 text-[10px] uppercase">
                              You
                            </Badge>
                          ) : null}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {m.email ?? "—"}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1">
                            {renderRoleBadge(m.role)}
                            {m.isFamily ? (
                              <Badge variant="secondary">
                                <Heart className="h-3 w-3 mr-1" />
                                Family
                              </Badge>
                            ) : null}
                            {m.isUnmoderated ? (
                              <Badge variant="outline" className="border-emerald-500/50 text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="h-3 w-3 mr-1" />
                                Unmoderated
                              </Badge>
                            ) : null}
                            {m.suspendedAt !== null ? (
                              <Badge
                                variant="outline"
                                className="border-destructive/50 text-destructive"
                              >
                                <Ban className="h-3 w-3 mr-1" />
                                Suspended
                              </Badge>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="text-center">
                          <span className="text-sm text-muted-foreground" title={`${m.counts.media} media · ${m.counts.messages} messages · ${m.counts.comments} comments`}>
                            {total} item{total === 1 ? "" : "s"}
                          </span>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {formatJoined(m.joinedAt)}
                        </TableCell>
                        {canManage ? (
                          <TableCell>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="sm">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                {m.isCurrentUser ? (
                                  <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                                    Limited actions on your own account
                                  </DropdownMenuLabel>
                                ) : null}
                                {!m.isCurrentUser ? (
                                  <>
                                    {m.role !== "contributor" ? (
                                      <DropdownMenuItem
                                        disabled={isPending}
                                        onSelect={(e) => {
                                          e.preventDefault()
                                          changeRole(m, "contributor", "Marked as contributor.")
                                        }}
                                      >
                                        <Heart className="h-4 w-4 mr-2" />
                                        Make Contributor
                                      </DropdownMenuItem>
                                    ) : null}
                                    {m.role !== "memorial_admin" ? (
                                      <DropdownMenuItem
                                        disabled={isPending}
                                        onSelect={(e) => {
                                          e.preventDefault()
                                          changeRole(m, "memorial_admin", "Promoted to Memorial Admin.")
                                        }}
                                      >
                                        <Shield className="h-4 w-4 mr-2" />
                                        Make Memorial Admin
                                      </DropdownMenuItem>
                                    ) : null}
                                    <DropdownMenuSeparator />
                                  </>
                                ) : null}
                                <DropdownMenuItem
                                  disabled={isPending}
                                  onSelect={(e) => {
                                    e.preventDefault()
                                    toggleFamily(m)
                                  }}
                                >
                                  {m.isFamily ? (
                                    <>
                                      <X className="h-4 w-4 mr-2" />
                                      Unmark as family
                                    </>
                                  ) : (
                                    <>
                                      <Heart className="h-4 w-4 mr-2" />
                                      Mark as family
                                    </>
                                  )}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  disabled={isPending}
                                  onSelect={(e) => {
                                    e.preventDefault()
                                    toggleUnmoderated(m)
                                  }}
                                >
                                  {m.isUnmoderated ? (
                                    <>
                                      <X className="h-4 w-4 mr-2" />
                                      Unmark unmoderated
                                    </>
                                  ) : (
                                    <>
                                      <CheckCircle2 className="h-4 w-4 mr-2" />
                                      Mark as unmoderated
                                    </>
                                  )}
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  onSelect={(e) => {
                                    e.preventDefault()
                                    openEditName(m)
                                  }}
                                >
                                  <Pencil className="mr-2 h-4 w-4" />
                                  Edit name
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onSelect={(e) => {
                                    e.preventDefault()
                                    sendMagicLink(m)
                                  }}
                                >
                                  <Mail className="mr-2 h-4 w-4" />
                                  Send magic link
                                </DropdownMenuItem>
                                {!m.isCurrentUser ? (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      disabled={isPending}
                                      onSelect={(e) => {
                                        e.preventDefault()
                                        toggleSuspend(m)
                                      }}
                                    >
                                      {m.suspendedAt !== null ? (
                                        <>
                                          <Heart className="mr-2 h-4 w-4" />
                                          Reinstate on this memorial
                                        </>
                                      ) : (
                                        <>
                                          <Ban className="mr-2 h-4 w-4" />
                                          Suspend on this memorial
                                        </>
                                      )}
                                    </DropdownMenuItem>
                                  </>
                                ) : null}
                                {!m.isCurrentUser && m.role !== null ? (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      className="text-destructive focus:text-destructive"
                                      onSelect={(e) => {
                                        e.preventDefault()
                                        setRemoveTarget(m)
                                      }}
                                    >
                                      <Trash2 className="mr-2 h-4 w-4" />
                                      Remove from this memorial
                                    </DropdownMenuItem>
                                  </>
                                ) : null}
                                {canDeleteUser && !m.isCurrentUser ? (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      className="text-destructive focus:text-destructive"
                                      disabled={isPending || !m.email}
                                      onSelect={(e) => {
                                        e.preventDefault()
                                        openDeleteUser(m)
                                      }}
                                      title={
                                        !m.email
                                          ? "User has no email on record; cannot safely delete."
                                          : "Permanently delete this user account from the entire platform"
                                      }
                                    >
                                      <Trash2 className="mr-2 h-4 w-4" />
                                      Delete user account (platform-wide)
                                    </DropdownMenuItem>
                                  </>
                                ) : null}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        ) : null}
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              <span className="inline-flex items-center gap-2">
                <MailPlus className="h-4 w-4" />
                Add a member
              </span>
            </DialogTitle>
            <DialogDescription>
              Enter an email and role. We&apos;ll email them a magic-link invitation to sign in
              (creating their account automatically if they don&apos;t have one yet).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="member-first-name">First name (optional)</Label>
              <Input
                id="member-first-name"
                type="text"
                value={inviteFirstName}
                onChange={(e) => setInviteFirstName(e.target.value)}
                placeholder="Jane"
                disabled={isPending}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="member-last-name">Last name (optional)</Label>
              <Input
                id="member-last-name"
                type="text"
                value={inviteLastName}
                onChange={(e) => setInviteLastName(e.target.value)}
                placeholder="Doe"
                disabled={isPending}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="member-email">Email</Label>
              <Input
                id="member-email"
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="name@example.com"
                disabled={isPending}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="member-role">Role</Label>
              <Select
                value={inviteRole}
                onValueChange={(v) => setInviteRole(v as SiteMemberRole)}
                disabled={isPending}
              >
                <SelectTrigger id="member-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="memorial_admin">Memorial Admin</SelectItem>
                  <SelectItem value="contributor">Contributor</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setInviteOpen(false)} disabled={isPending}>
              Cancel
            </Button>
            <Button onClick={submitInvite} disabled={isPending}>
              {isPending ? "Adding..." : "Add member"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={editNameTarget !== null}
        onOpenChange={(open) => {
          if (!open) setEditNameTarget(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit member name</DialogTitle>
            <DialogDescription>
              Update the display name for{" "}
              <span className="font-mono">{editNameTarget?.email ?? editNameTarget?.userId ?? ""}</span>.
              Leave blank to clear.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="edit-first-name">First name</Label>
              <Input
                id="edit-first-name"
                type="text"
                value={editFirstName}
                onChange={(e) => setEditFirstName(e.target.value)}
                placeholder="Jane"
                disabled={isPending}
                maxLength={200}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-last-name">Last name</Label>
              <Input
                id="edit-last-name"
                type="text"
                value={editLastName}
                onChange={(e) => setEditLastName(e.target.value)}
                placeholder="Doe"
                disabled={isPending}
                maxLength={200}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditNameTarget(null)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button onClick={submitEditName} disabled={isPending}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null)
            setDeleteConfirmEmail("")
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-destructive">Delete user account?</DialogTitle>
            <DialogDescription>
              This will permanently delete{" "}
              <span className="font-medium">
                {deleteTarget?.fullName ?? deleteTarget?.email ?? "this user"}
              </span>
              &apos;s account across the entire platform, along with their memberships
              and any reactions. They will lose access to every memorial they belong to.
              Their authored media, messages, and comments will remain but become
              anonymous. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="delete-user-confirm">
              Type{" "}
              <span className="font-mono text-foreground">
                {deleteTarget?.email ?? ""}
              </span>{" "}
              to confirm.
            </Label>
            <Input
              id="delete-user-confirm"
              type="email"
              autoComplete="off"
              value={deleteConfirmEmail}
              onChange={(e) => setDeleteConfirmEmail(e.target.value)}
              placeholder={deleteTarget?.email ?? ""}
              disabled={isPending}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setDeleteTarget(null)
                setDeleteConfirmEmail("")
              }}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              onClick={confirmDeleteUser}
              disabled={
                isPending
                || !deleteTarget?.email
                || deleteConfirmEmail.trim().toLowerCase()
                  !== (deleteTarget?.email ?? "").trim().toLowerCase()
              }
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete account permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={removeTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRemoveTarget(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this member?</AlertDialogTitle>
            <AlertDialogDescription>
              {removeTarget?.fullName ?? removeTarget?.email ?? "This user"} will lose access to{" "}
              <span className="font-medium">{siteName}</span>. Their existing contributions remain.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmRemove}
              disabled={isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
