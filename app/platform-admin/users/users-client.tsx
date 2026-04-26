"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { format } from "date-fns"
import {
  Copy,
  KeyRound,
  MoreHorizontal,
  Pencil,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserPlus,
} from "lucide-react"
import { toast } from "sonner"

import type { CanonicalRoleLabel, MemorialRole, PlatformRole } from "@/lib/authz/roles"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogClose,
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TooltipProvider } from "@/components/ui/tooltip"
import {
  addPlatformAdmin,
  deleteUser,
  previewUserDeletion,
  removePlatformAdmin,
  reinstatePlatformAdmin,
  setUserPassword,
  suspendPlatformAdmin,
  updatePlatformUserName,
  type DeleteUserCounts,
} from "./actions"

export type SiteMembership = {
  slug: string
  name: string
  role: MemorialRole
  roleLabel: CanonicalRoleLabel
}

export type AdminUserRow = {
  id: string
  email: string
  fullName: string | null
  createdAt: string | null
  platformRoles: PlatformRole[]
  platformRoleLabels: CanonicalRoleLabel[]
  activePlatformRoles: PlatformRole[]
  platformSuspendedAt: string | null
  siteMemberships: SiteMembership[]
}

type DialogState = {
  open: boolean
  user: AdminUserRow | null
  password: string
  confirm: string
  lastSetPassword: string | null
}

type AddDialogState = {
  open: boolean
  email: string
  createdTempPassword: string | null
}

type EditNameState = {
  open: boolean
  user: AdminUserRow | null
  value: string
  errorMessage: string | null
}

const initialEditNameState: EditNameState = {
  open: false,
  user: null,
  value: "",
  errorMessage: null,
}

type ConfirmState =
  | null
  | {
      kind: "suspend" | "reinstate" | "remove"
      user: AdminUserRow
    }

type DeleteState = {
  open: boolean
  user: AdminUserRow | null
  step: 1 | 2
  loading: boolean
  counts: DeleteUserCounts | null
  expectedEmail: string
  typedEmail: string
  errorMessage: string | null
}

const initialDeleteState: DeleteState = {
  open: false,
  user: null,
  step: 1,
  loading: false,
  counts: null,
  expectedEmail: "",
  typedEmail: "",
  errorMessage: null,
}

const initialDialogState: DialogState = {
  open: false,
  user: null,
  password: "",
  confirm: "",
  lastSetPassword: null,
}

export function UsersAdminClient({
  users,
  currentUserId,
  viewerPlatformRoles,
  loadError,
}: {
  users: AdminUserRow[]
  currentUserId: string
  viewerPlatformRoles: PlatformRole[]
  loadError: string | null
}) {
  const [search, setSearch] = useState("")
  const [dialog, setDialog] = useState<DialogState>(initialDialogState)
  const [addDialog, setAddDialog] = useState<AddDialogState>({
    open: false,
    email: "",
    createdTempPassword: null,
  })
  const [confirmState, setConfirmState] = useState<ConfirmState>(null)
  const [deleteState, setDeleteState] = useState<DeleteState>(initialDeleteState)
  const [editNameState, setEditNameState] = useState<EditNameState>(initialEditNameState)
  const [isPending, startTransition] = useTransition()
  const router = useRouter()

  const openEditName = (user: AdminUserRow) => {
    setEditNameState({
      open: true,
      user,
      value: user.fullName ?? "",
      errorMessage: null,
    })
  }

  const submitEditName = () => {
    if (!editNameState.user) return
    const target = editNameState.user
    const fullName = editNameState.value.trim()
    if (!fullName) {
      setEditNameState((s) => ({ ...s, errorMessage: "Name is required." }))
      return
    }
    if (fullName.length > 120) {
      setEditNameState((s) => ({ ...s, errorMessage: "Name must be 120 characters or fewer." }))
      return
    }
    startTransition(async () => {
      const result = await updatePlatformUserName({ targetUserId: target.id, fullName })
      if (!result.ok) {
        setEditNameState((s) => ({ ...s, errorMessage: result.error }))
        return
      }
      toast.success(`Name updated for ${target.email}`)
      setEditNameState(initialEditNameState)
      router.refresh()
    })
  }

  const openDeleteUser = (user: AdminUserRow) => {
    setDeleteState({
      ...initialDeleteState,
      open: true,
      user,
      loading: true,
    })
    startTransition(async () => {
      const preview = await previewUserDeletion(user.id)
      if (!preview.ok) {
        toast.error(preview.error)
        setDeleteState(initialDeleteState)
        return
      }
      setDeleteState((s) => ({
        ...s,
        loading: false,
        counts: preview.target.counts,
        expectedEmail: preview.target.email,
      }))
    })
  }

  const submitDelete = () => {
    if (!deleteState.user) return
    const target = deleteState.user
    const typed = deleteState.typedEmail.trim().toLowerCase()
    if (typed !== deleteState.expectedEmail) {
      setDeleteState((s) => ({ ...s, errorMessage: "Email does not match." }))
      return
    }
    startTransition(async () => {
      const result = await deleteUser({
        targetUserId: target.id,
        confirmEmail: typed,
      })
      if (!result.ok) {
        setDeleteState((s) => ({ ...s, errorMessage: result.error }))
        return
      }
      toast.success(`Deleted ${target.email}.`)
      setDeleteState(initialDeleteState)
      router.refresh()
    })
  }

  const viewerIsOwner = viewerPlatformRoles.includes("platform_owner")

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return users
    return users.filter((u) => {
      const haystack = [
        u.email,
        u.fullName ?? "",
        ...u.platformRoleLabels,
        ...u.siteMemberships.flatMap((m) => [m.name, m.slug, m.roleLabel]),
      ]
        .join(" ")
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [users, search])

  const openSetPassword = (user: AdminUserRow) => {
    setDialog({
      open: true,
      user,
      password: "",
      confirm: "",
      lastSetPassword: null,
    })
  }

  const closeDialog = () => setDialog(initialDialogState)

  const submitSetPassword = () => {
    if (!dialog.user) return
    if (dialog.password.length < 8) {
      toast.error("Password must be at least 8 characters.")
      return
    }
    if (dialog.password.length > 72) {
      toast.error("Password must be at most 72 characters.")
      return
    }
    if (dialog.password !== dialog.confirm) {
      toast.error("Passwords do not match.")
      return
    }
    const targetUser = dialog.user
    const password = dialog.password
    startTransition(async () => {
      const result = await setUserPassword(targetUser.id, password)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(`Password updated for ${targetUser.email}`)
      setDialog((s) => ({ ...s, password: "", confirm: "", lastSetPassword: password }))
      router.refresh()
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

  const submitAdd = () => {
    const email = addDialog.email.trim().toLowerCase()
    if (!email) {
      toast.error("Email is required.")
      return
    }
    startTransition(async () => {
      const result = await addPlatformAdmin({ email, role: "platform_admin" })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(`Granted Platform Admin to ${email}`)
      setAddDialog({
        open: true,
        email,
        createdTempPassword: result.createdTempPassword ?? null,
      })
      router.refresh()
    })
  }

  const closeAddDialog = () => {
    setAddDialog({ open: false, email: "", createdTempPassword: null })
  }

  const runConfirm = () => {
    if (!confirmState) return
    const { kind, user } = confirmState
    startTransition(async () => {
      const action =
        kind === "suspend"
          ? suspendPlatformAdmin
          : kind === "reinstate"
            ? reinstatePlatformAdmin
            : removePlatformAdmin
      const result = await action(user.id)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      const verb =
        kind === "suspend" ? "Suspended" : kind === "reinstate" ? "Reinstated" : "Removed"
      toast.success(`${verb} platform access for ${user.email}`)
      setConfirmState(null)
      router.refresh()
    })
  }

  return (
    <TooltipProvider delayDuration={150}>
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>All users</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">
                Viewing as <span className="font-medium">{viewerIsOwner ? "Platform Owner" : "Platform Admin"}</span>.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search by name, email, role, or site"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Button
                size="sm"
                onClick={() => setAddDialog({ open: true, email: "", createdTempPassword: null })}
              >
                <UserPlus className="mr-1 h-4 w-4" />
                Add platform admin
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loadError ? (
            <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
              Could not load users: {loadError}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Platform role</TableHead>
                    <TableHead>Site memberships</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="w-[60px] text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground">
                        No users found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filtered.map((u) => {
                      const isSelf = u.id === currentUserId
                      const isPlatformAdminTarget = u.platformRoles.length > 0
                      const isOwnerTarget = u.platformRoles.includes("platform_owner")
                      const isSuspended = Boolean(u.platformSuspendedAt)
                      const canManageThisTarget = !isOwnerTarget || viewerIsOwner

                      const lifecycleAction = !isPlatformAdminTarget
                        ? "make"
                        : isSuspended
                          ? "reinstate"
                          : "active"

                      return (
                        <TableRow key={u.id}>
                          <TableCell className="font-medium">
                            {u.fullName || <span className="text-muted-foreground">—</span>}
                          </TableCell>
                          <TableCell className="font-mono text-xs sm:text-sm">{u.email}</TableCell>
                          <TableCell>
                            {u.platformRoleLabels.length === 0 ? (
                              <span className="text-muted-foreground">—</span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {u.platformRoleLabels.map((label) => (
                                  <Badge
                                    key={label}
                                    className={isSuspended ? "bg-muted text-muted-foreground" : "bg-primary"}
                                  >
                                    <Shield className="mr-1 h-3 w-3" />
                                    {label}
                                  </Badge>
                                ))}
                                {isSuspended ? (
                                  <Badge variant="outline" className="border-amber-500/50 text-amber-700 dark:text-amber-400">
                                    Suspended
                                  </Badge>
                                ) : null}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            {u.siteMemberships.length === 0 ? (
                              <span className="text-muted-foreground">—</span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {u.siteMemberships.map((m) => (
                                  <Badge key={`${u.id}-${m.slug}-${m.role}`} variant="secondary">
                                    {m.name}
                                    <span className="ml-1 text-muted-foreground">· {m.roleLabel}</span>
                                  </Badge>
                                ))}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-muted-foreground">
                            {u.createdAt ? format(new Date(u.createdAt), "MMM d, yyyy") : "—"}
                          </TableCell>
                          <TableCell className="text-right">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button size="icon" variant="ghost" aria-label="Row actions">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-56">
                                <DropdownMenuItem
                                  onSelect={(e) => {
                                    e.preventDefault()
                                    openEditName(u)
                                  }}
                                >
                                  <Pencil className="mr-2 h-4 w-4" />
                                  Edit name
                                </DropdownMenuItem>

                                <DropdownMenuSeparator />

                                {isSelf ? (
                                  <DropdownMenuItem disabled>
                                    <KeyRound className="mr-2 h-4 w-4" />
                                    Set password (use /auth/update-password)
                                  </DropdownMenuItem>
                                ) : (
                                  <DropdownMenuItem onSelect={() => openSetPassword(u)}>
                                    <KeyRound className="mr-2 h-4 w-4" />
                                    Set password
                                  </DropdownMenuItem>
                                )}

                                <DropdownMenuSeparator />

                                {lifecycleAction === "make" ? (
                                  <DropdownMenuItem
                                    disabled={isSelf || !canManageThisTarget || isPending}
                                    onSelect={() => {
                                      startTransition(async () => {
                                        const result = await addPlatformAdmin({
                                          targetUserId: u.id,
                                          role: "platform_admin",
                                        })
                                        if (!result.ok) {
                                          toast.error(result.error)
                                          return
                                        }
                                        toast.success(`${u.email} is now a Platform Admin`)
                                        router.refresh()
                                      })
                                    }}
                                  >
                                    <ShieldCheck className="mr-2 h-4 w-4" />
                                    Make platform admin
                                  </DropdownMenuItem>
                                ) : null}

                                {lifecycleAction === "active" ? (
                                  <DropdownMenuItem
                                    disabled={isSelf || !canManageThisTarget}
                                    onSelect={() => setConfirmState({ kind: "suspend", user: u })}
                                  >
                                    <ShieldOff className="mr-2 h-4 w-4" />
                                    Suspend platform access
                                  </DropdownMenuItem>
                                ) : null}

                                {lifecycleAction === "reinstate" ? (
                                  <DropdownMenuItem
                                    disabled={isSelf || !canManageThisTarget}
                                    onSelect={() => setConfirmState({ kind: "reinstate", user: u })}
                                  >
                                    <ShieldCheck className="mr-2 h-4 w-4" />
                                    Reinstate platform access
                                  </DropdownMenuItem>
                                ) : null}

                                {isPlatformAdminTarget ? (
                                  <DropdownMenuItem
                                    disabled={isSelf || !canManageThisTarget}
                                    className="text-destructive focus:text-destructive"
                                    onSelect={() => setConfirmState({ kind: "remove", user: u })}
                                  >
                                    <Trash2 className="mr-2 h-4 w-4" />
                                    Remove platform admin
                                  </DropdownMenuItem>
                                ) : null}

                                <DropdownMenuSeparator />

                                <DropdownMenuItem
                                  disabled={isSelf || (isPlatformAdminTarget && !canManageThisTarget)}
                                  className="text-destructive focus:text-destructive"
                                  onSelect={() => openDeleteUser(u)}
                                >
                                  <Trash2 className="mr-2 h-4 w-4" />
                                  Delete user...
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit name dialog */}
      <Dialog
        open={editNameState.open}
        onOpenChange={(open) => {
          if (!open) setEditNameState(initialEditNameState)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="h-4 w-4" />
              Edit name
            </DialogTitle>
            <DialogDescription>
              {editNameState.user ? (
                <>
                  Update the display name for{" "}
                  <span className="font-mono">{editNameState.user.email}</span>.
                </>
              ) : null}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="edit-user-name">Display name</Label>
            <Input
              id="edit-user-name"
              value={editNameState.value}
              maxLength={120}
              autoFocus
              onChange={(e) =>
                setEditNameState((s) => ({ ...s, value: e.target.value, errorMessage: null }))
              }
              onKeyDown={(e) => {
                if (e.key === "Enter" && !isPending) {
                  e.preventDefault()
                  submitEditName()
                }
              }}
              placeholder="e.g. Ada Lovelace"
            />
            {editNameState.errorMessage ? (
              <p className="text-xs text-destructive">{editNameState.errorMessage}</p>
            ) : null}
          </div>

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancel
              </Button>
            </DialogClose>
            <Button type="button" onClick={submitEditName} disabled={isPending}>
              {isPending ? "Saving..." : "Save name"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Set password dialog */}
      <Dialog
        open={dialog.open}
        onOpenChange={(open) => {
          if (!open) closeDialog()
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-4 w-4" />
              Set password
            </DialogTitle>
            <DialogDescription>
              {dialog.user ? (
                <>
                  Set a new login password for{" "}
                  <span className="font-mono">{dialog.user.email}</span>.
                </>
              ) : null}
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-md border border-amber-500/40 bg-amber-500/5 p-3 text-sm text-amber-700 dark:text-amber-400">
            <div className="flex items-start gap-2">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-medium">Destructive action</p>
                <p className="text-xs">
                  This immediately replaces the user&apos;s login password. Existing
                  sessions may be invalidated by Supabase, signing the user out on
                  next request. Hand off the new password through a secure channel.
                </p>
              </div>
            </div>
          </div>

          {dialog.lastSetPassword ? (
            <div className="space-y-2 rounded-md border bg-muted/40 p-3 text-sm">
              <p className="font-medium">Password updated.</p>
              <div className="flex items-center gap-2">
                <Input value={dialog.lastSetPassword} readOnly className="font-mono" />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => copyToClipboard(dialog.lastSetPassword!)}
                >
                  <Copy className="h-4 w-4" />
                  <span className="sr-only">Copy password</span>
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Copy the password now and share it out-of-band. It will not be shown again.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="set-password">New password</Label>
                <Input
                  id="set-password"
                  type="password"
                  value={dialog.password}
                  autoComplete="new-password"
                  onChange={(e) => setDialog((s) => ({ ...s, password: e.target.value }))}
                  placeholder="At least 8 characters"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-password-confirm">Confirm password</Label>
                <Input
                  id="set-password-confirm"
                  type="password"
                  value={dialog.confirm}
                  autoComplete="new-password"
                  onChange={(e) => setDialog((s) => ({ ...s, confirm: e.target.value }))}
                  placeholder="Repeat the new password"
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                {dialog.lastSetPassword ? "Done" : "Cancel"}
              </Button>
            </DialogClose>
            {!dialog.lastSetPassword ? (
              <Button type="button" onClick={submitSetPassword} disabled={isPending}>
                {isPending ? "Setting..." : "Set password"}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add platform admin dialog */}
      <Dialog
        open={addDialog.open}
        onOpenChange={(open) => {
          if (!open) closeAddDialog()
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="h-4 w-4" />
              Add a platform admin
            </DialogTitle>
            <DialogDescription>
              Grants <span className="font-medium">Platform Admin</span> to an existing user, or creates the
              account with a temporary password if the email is new.
            </DialogDescription>
          </DialogHeader>

          {addDialog.createdTempPassword ? (
            <div className="space-y-2 rounded-md border bg-muted/40 p-3 text-sm">
              <p className="font-medium">Account created.</p>
              <p className="text-xs text-muted-foreground">
                Temp password for <span className="font-mono">{addDialog.email}</span>:
              </p>
              <div className="flex items-center gap-2">
                <Input value={addDialog.createdTempPassword} readOnly className="font-mono" />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => copyToClipboard(addDialog.createdTempPassword!)}
                >
                  <Copy className="h-4 w-4" />
                  <span className="sr-only">Copy temp password</span>
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Hand this off out-of-band. Use Set password to change it later.
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="add-platform-admin-email">Email</Label>
              <Input
                id="add-platform-admin-email"
                type="email"
                placeholder="someone@example.com"
                value={addDialog.email}
                onChange={(e) => setAddDialog((s) => ({ ...s, email: e.target.value }))}
              />
            </div>
          )}

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                {addDialog.createdTempPassword ? "Done" : "Cancel"}
              </Button>
            </DialogClose>
            {!addDialog.createdTempPassword ? (
              <Button type="button" onClick={submitAdd} disabled={isPending}>
                {isPending ? "Granting..." : "Grant Platform Admin"}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Suspend / reinstate / remove confirmation */}
      <AlertDialog
        open={confirmState !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmState(null)
        }}
      >
        <AlertDialogContent>
          {confirmState ? (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {confirmState.kind === "suspend"
                    ? "Suspend platform access?"
                    : confirmState.kind === "reinstate"
                      ? "Reinstate platform access?"
                      : "Remove platform admin?"}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {confirmState.kind === "suspend" ? (
                    <>
                      Suspends platform-level access for{" "}
                      <span className="font-mono">{confirmState.user.email}</span>. Their account and
                      memorial-level memberships are preserved.
                    </>
                  ) : confirmState.kind === "reinstate" ? (
                    <>
                      Restores platform-level access for{" "}
                      <span className="font-mono">{confirmState.user.email}</span>.
                    </>
                  ) : (
                    <>
                      This removes platform-level access for{" "}
                      <span className="font-mono">{confirmState.user.email}</span>; the user keeps any
                      memorial-level access.
                    </>
                  )}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={runConfirm} disabled={isPending}>
                  {confirmState.kind === "suspend"
                    ? "Suspend"
                    : confirmState.kind === "reinstate"
                      ? "Reinstate"
                      : "Remove"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          ) : null}
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete user (two-step) */}
      <Dialog
        open={deleteState.open}
        onOpenChange={(open) => {
          if (!open) setDeleteState(initialDeleteState)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="h-4 w-4" />
              Delete user
            </DialogTitle>
            <DialogDescription>
              {deleteState.user ? (
                <>
                  Permanently deletes <span className="font-mono">{deleteState.user.email}</span>.
                  Memorial content (media, messages, comments) is preserved with the author cleared
                  to &quot;deleted user.&quot;
                </>
              ) : null}
            </DialogDescription>
          </DialogHeader>

          {deleteState.loading ? (
            <p className="text-sm text-muted-foreground">Loading impact summary...</p>
          ) : deleteState.step === 1 ? (
            <div className="space-y-3">
              <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">
                This action is permanent and cannot be undone. The auth account, profile, and all
                membership grants are removed.
              </div>
              {deleteState.counts ? (
                <ul className="rounded-md border bg-muted/40 p-3 text-sm">
                  <li>
                    <strong>{deleteState.counts.platformMemberships}</strong> platform membership(s) removed
                  </li>
                  <li>
                    <strong>{deleteState.counts.siteMemberships}</strong> site membership(s) removed
                  </li>
                  <li>
                    <strong>{deleteState.counts.media}</strong> media item(s) preserved (author cleared)
                  </li>
                  <li>
                    <strong>{deleteState.counts.messages}</strong> message(s) preserved (author cleared)
                  </li>
                  <li>
                    <strong>{deleteState.counts.comments}</strong> comment(s) preserved (author cleared)
                  </li>
                </ul>
              ) : null}
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="delete-confirm-email">
                Type <span className="font-mono">{deleteState.expectedEmail}</span> to confirm
              </Label>
              <Input
                id="delete-confirm-email"
                value={deleteState.typedEmail}
                onChange={(e) =>
                  setDeleteState((s) => ({ ...s, typedEmail: e.target.value, errorMessage: null }))
                }
                placeholder={deleteState.expectedEmail}
                autoFocus
              />
              {deleteState.errorMessage ? (
                <p className="text-xs text-destructive">{deleteState.errorMessage}</p>
              ) : null}
            </div>
          )}

          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost">Cancel</Button>
            </DialogClose>
            {deleteState.step === 1 && !deleteState.loading ? (
              <Button
                variant="destructive"
                onClick={() => setDeleteState((s) => ({ ...s, step: 2 }))}
              >
                Continue
              </Button>
            ) : deleteState.step === 2 ? (
              <Button
                variant="destructive"
                onClick={submitDelete}
                disabled={
                  isPending
                  || deleteState.typedEmail.trim().toLowerCase() !== deleteState.expectedEmail
                }
              >
                {isPending ? "Deleting..." : "Delete forever"}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </TooltipProvider>
  )
}
