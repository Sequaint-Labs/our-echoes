"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Copy, KeyRound, Mail, MoreHorizontal, Pencil, Trash2, UserPlus } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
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
  addSiteMember,
  changeSiteMemberRole,
  removeSiteMember,
  resetSiteMemberPassword,
  sendSiteMemberMagicLink,
  updateSiteMemberName,
  type SiteMemberRole,
} from "./actions"

export type MemberRow = {
  userId: string
  fullName: string | null
  email: string | null
  role: SiteMemberRole
  isCurrentUser: boolean
}

export type MembersClientProps = {
  siteId: string
  siteName: string
  members: MemberRow[]
  canManage: boolean
}

const ROLE_LABEL: Record<SiteMemberRole, string> = {
  memorial_owner: "Memorial Owner",
  memorial_admin: "Memorial Admin",
  contributor: "Contributor",
}

export function MembersClient({ siteId, siteName, members, canManage }: MembersClientProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteEmail, setInviteEmail] = useState("")
  const [inviteFullName, setInviteFullName] = useState("")
  const [inviteRole, setInviteRole] = useState<SiteMemberRole>("memorial_admin")
  const [tempPassword, setTempPassword] = useState<string | null>(null)
  const [tempPasswordEmail, setTempPasswordEmail] = useState<string | null>(null)
  const [removeTarget, setRemoveTarget] = useState<MemberRow | null>(null)
  const [editNameTarget, setEditNameTarget] = useState<MemberRow | null>(null)
  const [editNameValue, setEditNameValue] = useState("")
  const [resetTarget, setResetTarget] = useState<MemberRow | null>(null)

  const submitInvite = () => {
    const email = inviteEmail.trim().toLowerCase()
    if (!email) {
      toast.error("Enter an email.")
      return
    }
    const fullName = inviteFullName.trim()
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
      toast.success("Member added.")
      setInviteEmail("")
      setInviteFullName("")
      setInviteOpen(false)
      if (result.createdTempPassword) {
        setTempPassword(result.createdTempPassword)
        setTempPasswordEmail(email)
      }
      router.refresh()
    })
  }

  const changeRole = (member: MemberRow, role: SiteMemberRole) => {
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
      toast.success(`Role updated to ${ROLE_LABEL[role]}.`)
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
    setEditNameValue(member.fullName ?? "")
  }

  const submitEditName = () => {
    if (!editNameTarget) return
    const target = editNameTarget
    const fullName = editNameValue.trim()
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

  const confirmResetPassword = () => {
    if (!resetTarget) return
    const target = resetTarget
    startTransition(async () => {
      const result = await resetSiteMemberPassword(siteId, target.userId)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      setResetTarget(null)
      setTempPassword(result.tempPassword)
      setTempPasswordEmail(target.email ?? target.fullName ?? target.userId)
      toast.success("Password reset.")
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

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3 pl-12 md:pl-0">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold text-primary">Members</h1>
          <p className="text-muted-foreground">
            Manage who can administer or contribute to <span className="font-medium">{siteName}</span>.
          </p>
        </div>
        {canManage ? (
          <Button onClick={() => setInviteOpen(true)} className="shrink-0">
            <UserPlus className="mr-2 h-4 w-4" />
            Add member
          </Button>
        ) : null}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{members.length} member{members.length === 1 ? "" : "s"}</CardTitle>
          <CardDescription>
            Memorial Owners can promote, demote, or remove members. Contributors can add content
            but cannot manage settings or other members.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {members.length === 0 ? (
            <p className="text-sm text-muted-foreground">No members yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="py-2 pr-4 font-medium">Name</th>
                    <th className="py-2 pr-4 font-medium">Email</th>
                    <th className="py-2 pr-4 font-medium">Role</th>
                    {canManage ? <th className="py-2 pr-4 font-medium" /> : null}
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => (
                    <tr key={m.userId} className="border-b border-border/60 last:border-b-0">
                      <td className="py-3 pr-4 font-medium text-foreground">
                        {m.fullName ?? "—"}
                        {m.isCurrentUser ? (
                          <Badge variant="secondary" className="ml-2 text-[10px] uppercase">
                            You
                          </Badge>
                        ) : null}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-muted-foreground">
                        {m.email ?? "—"}
                      </td>
                      <td className="py-3 pr-4">
                        {canManage && !m.isCurrentUser ? (
                          <Select
                            value={m.role}
                            onValueChange={(v) => changeRole(m, v as SiteMemberRole)}
                            disabled={isPending}
                          >
                            <SelectTrigger className="h-8 w-[180px]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="memorial_owner">Memorial Owner</SelectItem>
                              <SelectItem value="memorial_admin">Memorial Admin</SelectItem>
                              <SelectItem value="contributor">Contributor</SelectItem>
                            </SelectContent>
                          </Select>
                        ) : (
                          <Badge variant="outline">{ROLE_LABEL[m.role]}</Badge>
                        )}
                      </td>
                      {canManage ? (
                        <td className="py-3 pr-4 text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon">
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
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
                                  setResetTarget(m)
                                }}
                              >
                                <KeyRound className="mr-2 h-4 w-4" />
                                Reset password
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
                              {m.isCurrentUser ? null : (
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
                                    Remove from site
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a member</DialogTitle>
            <DialogDescription>
              Enter an email and role. If the person doesn&apos;t have an account yet, we&apos;ll create
              one and surface a temporary password for you to share securely.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="member-name">Full name (optional)</Label>
              <Input
                id="member-name"
                type="text"
                value={inviteFullName}
                onChange={(e) => setInviteFullName(e.target.value)}
                placeholder="Jane Doe"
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
                  <SelectItem value="memorial_owner">Memorial Owner</SelectItem>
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
              Add member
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
          <div className="space-y-2">
            <Label htmlFor="edit-name">Full name</Label>
            <Input
              id="edit-name"
              type="text"
              value={editNameValue}
              onChange={(e) => setEditNameValue(e.target.value)}
              placeholder="Jane Doe"
              disabled={isPending}
              maxLength={200}
            />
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
        open={tempPassword !== null}
        onOpenChange={(open) => {
          if (!open) {
            setTempPassword(null)
            setTempPasswordEmail(null)
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Temporary password</DialogTitle>
            <DialogDescription>
              We generated a temporary password for{" "}
              <span className="font-mono">{tempPasswordEmail}</span>. Share it with them
              securely. They should change it on their next sign-in. We will not show it again.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-md border border-border bg-secondary/40 p-3 font-mono text-sm">
            {tempPassword}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                if (tempPassword) {
                  navigator.clipboard.writeText(tempPassword)
                  toast.success("Copied to clipboard.")
                }
              }}
            >
              <Copy className="mr-2 h-4 w-4" />
              Copy
            </Button>
            <Button
              onClick={() => {
                setTempPassword(null)
                setTempPasswordEmail(null)
              }}
            >
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={resetTarget !== null}
        onOpenChange={(open) => {
          if (!open) setResetTarget(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset this member&apos;s password?</AlertDialogTitle>
            <AlertDialogDescription>
              We&apos;ll generate a new temporary password for{" "}
              {resetTarget?.fullName ?? resetTarget?.email ?? "this user"} and show it to you once.
              Their existing password will stop working immediately.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmResetPassword} disabled={isPending}>
              Reset password
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
