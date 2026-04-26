"use client"

import { useState, useTransition } from "react"
import { Copy, Crown, Shield, Trash2, UserPlus, Users } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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
  transferSiteOwnership,
} from "./actions"

export type SiteSummary = {
  id: string
  slug: string
  name: string | null
  createdAt: string
  isActive: boolean
  suspendedAt: string | null
  suspensionReason: string | null
  deletedAt: string | null
  scheduledPurgeAt: string | null
}

export type MemorialRole = "memorial_owner" | "memorial_admin" | "contributor"

export type SiteMemberRow = {
  userId: string
  role: MemorialRole
  fullName: string | null
  email: string | null
}

const ROLE_LABEL: Record<MemorialRole, string> = {
  memorial_owner: "Memorial Owner",
  memorial_admin: "Memorial Admin",
  contributor: "Contributor",
}

type AddDialogState = {
  open: boolean
  email: string
  role: MemorialRole
  createdTempPassword: string | null
}

type RemoveState = { open: boolean; member: SiteMemberRow | null }

type TransferState = {
  open: boolean
  fromUserId: string | null
  toUserId: string
}

export function SiteMembersClient({
  site,
  members,
  currentUserId,
}: {
  site: SiteSummary
  members: SiteMemberRow[]
  currentUserId: string
}) {
  const [addState, setAddState] = useState<AddDialogState>({
    open: false,
    email: "",
    role: "memorial_admin",
    createdTempPassword: null,
  })
  const [removeState, setRemoveState] = useState<RemoveState>({ open: false, member: null })
  const [transferState, setTransferState] = useState<TransferState>({
    open: false,
    fromUserId: null,
    toUserId: "",
  })
  const [isPending, startTransition] = useTransition()

  const owners = members.filter((m) => m.role === "memorial_owner")
  const admins = members.filter((m) => m.role === "memorial_admin")
  const contributors = members.filter((m) => m.role === "contributor")

  const submitAdd = () => {
    const email = addState.email.trim().toLowerCase()
    if (!email) {
      toast.error("Email is required.")
      return
    }
    startTransition(async () => {
      const result = await addSiteMember({ siteId: site.id, email, role: addState.role })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(`Added ${email} as ${ROLE_LABEL[addState.role]}.`)
      setAddState((s) => ({ ...s, createdTempPassword: result.createdTempPassword ?? null }))
    })
  }

  const handleRoleChange = (member: SiteMemberRow, newRole: MemorialRole) => {
    if (member.role === newRole) return
    startTransition(async () => {
      const result = await changeSiteMemberRole({
        siteId: site.id,
        targetUserId: member.userId,
        role: newRole,
      })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(`Set ${member.email ?? member.userId} to ${ROLE_LABEL[newRole]}.`)
    })
  }

  const submitRemove = () => {
    if (!removeState.member) return
    const m = removeState.member
    startTransition(async () => {
      const result = await removeSiteMember({ siteId: site.id, targetUserId: m.userId })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(`Removed ${m.email ?? m.userId} from this memorial.`)
      setRemoveState({ open: false, member: null })
    })
  }

  const submitTransfer = () => {
    const fromUserId = transferState.fromUserId
    const toUserId = transferState.toUserId
    if (!fromUserId || !toUserId) return
    startTransition(async () => {
      const result = await transferSiteOwnership({
        siteId: site.id,
        fromUserId,
        toUserId,
      })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success("Memorial ownership transferred.")
      setTransferState({ open: false, fromUserId: null, toUserId: "" })
    })
  }

  const copyToClipboard = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      toast.success("Copied to clipboard.")
    } catch {
      toast.error("Could not copy to clipboard.")
    }
  }

  const renderRow = (m: SiteMemberRow) => {
    const isSelf = m.userId === currentUserId
    const transferEligibleTargets = owners.filter((o) => o.userId !== m.userId)
    return (
      <tr key={m.userId} className="border-b border-border/60 last:border-b-0">
        <td className="py-2 pr-4 text-sm">
          <div className="font-medium">{m.fullName ?? <span className="text-muted-foreground">—</span>}</div>
          <div className="font-mono text-xs text-muted-foreground">{m.email ?? "(no profile email)"}</div>
        </td>
        <td className="py-2 pr-4">
          <Select
            value={m.role}
            onValueChange={(v) => handleRoleChange(m, v as MemorialRole)}
          >
            <SelectTrigger className="h-8 w-[170px]" disabled={isPending}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="memorial_owner">Memorial Owner</SelectItem>
              <SelectItem value="memorial_admin">Memorial Admin</SelectItem>
              <SelectItem value="contributor">Contributor</SelectItem>
            </SelectContent>
          </Select>
        </td>
        <td className="py-2 pr-4 text-right">
          <div className="flex items-center justify-end gap-2">
            {m.role === "memorial_owner" && transferEligibleTargets.length > 0 ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setTransferState({ open: true, fromUserId: m.userId, toUserId: "" })
                }
              >
                <Crown className="mr-1 h-3 w-3" />
                Transfer
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive hover:text-destructive"
              disabled={isSelf}
              onClick={() => setRemoveState({ open: true, member: m })}
            >
              <Trash2 className="mr-1 h-3 w-3" />
              Remove
            </Button>
          </div>
        </td>
      </tr>
    )
  }

  const renderGroup = (
    label: string,
    icon: React.ReactNode,
    rows: SiteMemberRow[],
  ) => (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          {icon}
          {label}
          <Badge variant="secondary" className="ml-1">{rows.length}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">None.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2 pr-4 font-medium">User</th>
                  <th className="py-2 pr-4 font-medium">Role</th>
                  <th className="py-2 pr-4 font-medium" />
                </tr>
              </thead>
              <tbody>{rows.map(renderRow)}</tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )

  const transferTargets = transferState.fromUserId
    ? owners.filter((o) => o.userId !== transferState.fromUserId)
    : []

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Members</h2>
          <p className="text-sm text-muted-foreground">
            Platform-side override. Memorial Owners also manage their own admins from /admin.
          </p>
        </div>
        <Button
          onClick={() =>
            setAddState({
              open: true,
              email: "",
              role: "memorial_admin",
              createdTempPassword: null,
            })
          }
        >
          <UserPlus className="mr-1 h-4 w-4" /> Add member
        </Button>
      </div>

      {renderGroup("Memorial Owners", <Crown className="h-4 w-4 text-amber-500" />, owners)}
      {renderGroup("Memorial Admins", <Shield className="h-4 w-4 text-primary" />, admins)}
      {renderGroup("Contributors", <Users className="h-4 w-4 text-muted-foreground" />, contributors)}

      {/* Add member dialog */}
      <Dialog
        open={addState.open}
        onOpenChange={(open) => {
          if (!open) {
            setAddState({ open: false, email: "", role: "memorial_admin", createdTempPassword: null })
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="h-4 w-4" />
              Add member
            </DialogTitle>
            <DialogDescription>
              Grant a memorial role to an existing user, or create the account with a temporary
              password if the email is new.
            </DialogDescription>
          </DialogHeader>

          {addState.createdTempPassword ? (
            <div className="space-y-2 rounded-md border bg-muted/40 p-3 text-sm">
              <p className="font-medium">Account created.</p>
              <p className="text-xs text-muted-foreground">
                Temp password for <span className="font-mono">{addState.email}</span>:
              </p>
              <div className="flex items-center gap-2">
                <Input value={addState.createdTempPassword} readOnly className="font-mono" />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => copyToClipboard(addState.createdTempPassword!)}
                >
                  <Copy className="h-4 w-4" />
                  <span className="sr-only">Copy temp password</span>
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Hand this off out-of-band. Use /platform-admin/users to change it later.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="add-member-email">Email</Label>
                <Input
                  id="add-member-email"
                  type="email"
                  placeholder="someone@example.com"
                  value={addState.email}
                  onChange={(e) => setAddState((s) => ({ ...s, email: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="add-member-role">Role</Label>
                <Select
                  value={addState.role}
                  onValueChange={(v) => setAddState((s) => ({ ...s, role: v as MemorialRole }))}
                >
                  <SelectTrigger id="add-member-role">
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
          )}

          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost">{addState.createdTempPassword ? "Done" : "Cancel"}</Button>
            </DialogClose>
            {!addState.createdTempPassword ? (
              <Button onClick={submitAdd} disabled={isPending}>
                {isPending ? "Adding..." : "Add member"}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Remove confirm */}
      <AlertDialog
        open={removeState.open}
        onOpenChange={(open) => {
          if (!open) setRemoveState({ open: false, member: null })
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove member?</AlertDialogTitle>
            <AlertDialogDescription>
              {removeState.member ? (
                <>
                  Removes <span className="font-mono">{removeState.member.email ?? removeState.member.userId}</span>
                  {" "}from <span className="font-mono">{site.slug}</span>. The user account is preserved;
                  only this site membership is dropped.
                </>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={submitRemove} disabled={isPending}>
              {isPending ? "Removing..." : "Remove"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Transfer ownership */}
      <Dialog
        open={transferState.open}
        onOpenChange={(open) => {
          if (!open) setTransferState({ open: false, fromUserId: null, toUserId: "" })
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Crown className="h-4 w-4 text-amber-500" />
              Transfer ownership
            </DialogTitle>
            <DialogDescription>
              Demotes the source Memorial Owner to Memorial Admin. The destination must already be
              a Memorial Owner; if not, add them as Owner first.
            </DialogDescription>
          </DialogHeader>
          {transferTargets.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No other Memorial Owners exist. Add another Memorial Owner first, then transfer.
            </p>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="transfer-target">Destination owner</Label>
              <Select
                value={transferState.toUserId}
                onValueChange={(v) => setTransferState((s) => ({ ...s, toUserId: v }))}
              >
                <SelectTrigger id="transfer-target">
                  <SelectValue placeholder="Choose destination" />
                </SelectTrigger>
                <SelectContent>
                  {transferTargets.map((t) => (
                    <SelectItem key={t.userId} value={t.userId}>
                      {t.fullName ?? t.email ?? t.userId}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost">Cancel</Button>
            </DialogClose>
            <Button
              onClick={submitTransfer}
              disabled={isPending || !transferState.toUserId || transferTargets.length === 0}
            >
              {isPending ? "Transferring..." : "Transfer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
