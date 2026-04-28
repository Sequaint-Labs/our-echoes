"use client"

import { Fragment, useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { format } from "date-fns"
import {
  Building2,
  ChevronDown,
  ChevronRight,
  Copy,
  KeyRound,
  Pencil,
  Plus,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCog,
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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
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
} from "../users/actions"
import {
  addUserToSiteAsPlatformAdmin,
  changeUserSiteRoleAsPlatformAdmin,
  removeUserFromSiteAsPlatformAdmin,
} from "./actions"

export type SiteMembership = {
  siteId: string
  slug: string
  name: string
  role: MemorialRole
  roleLabel: CanonicalRoleLabel
}

export type SitePickerOption = {
  id: string
  slug: string
  displayName: string
  suspended: boolean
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
  firstName: string
  lastName: string
  errorMessage: string | null
}

const initialEditNameState: EditNameState = {
  open: false,
  user: null,
  firstName: "",
  lastName: "",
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

type SiteAdminsState = {
  open: boolean
  user: AdminUserRow | null
  pickerSiteId: string
  pickerRole: MemorialRole
  errorMessage: string | null
}

const initialSiteAdminsState: SiteAdminsState = {
  open: false,
  user: null,
  pickerSiteId: "",
  pickerRole: "memorial_admin",
  errorMessage: null,
}

const ROLE_OPTIONS: { value: MemorialRole; label: string }[] = [
  { value: "memorial_admin", label: "Memorial Admin" },
  { value: "contributor", label: "Contributor" },
]

export function AdminsManagementClient({
  users,
  currentUserId,
  viewerPlatformRoles,
  sitePickerOptions,
  loadError,
}: {
  users: AdminUserRow[]
  currentUserId: string
  viewerPlatformRoles: PlatformRole[]
  sitePickerOptions: SitePickerOption[]
  loadError: string | null
}) {
  const [search, setSearch] = useState("")
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [dialog, setDialog] = useState<DialogState>(initialDialogState)
  const [addDialog, setAddDialog] = useState<AddDialogState>({
    open: false,
    email: "",
    createdTempPassword: null,
  })
  const [confirmState, setConfirmState] = useState<ConfirmState>(null)
  const [deleteState, setDeleteState] = useState<DeleteState>(initialDeleteState)
  const [editNameState, setEditNameState] = useState<EditNameState>(initialEditNameState)
  const [siteAdmins, setSiteAdmins] = useState<SiteAdminsState>(initialSiteAdminsState)
  const [isPending, startTransition] = useTransition()
  const router = useRouter()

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

  // ----- Edit name -----
  const openEditName = (user: AdminUserRow) => {
    const parts = (user.fullName ?? "").split(" ")
    setEditNameState({
      open: true,
      user,
      firstName: parts[0] ?? "",
      lastName: parts.slice(1).join(" "),
      errorMessage: null,
    })
  }

  const submitEditName = () => {
    if (!editNameState.user) return
    const target = editNameState.user
    const firstName = editNameState.firstName.trim()
    const lastName = editNameState.lastName.trim()
    if (!firstName) {
      setEditNameState((s) => ({ ...s, errorMessage: "First name is required." }))
      return
    }
    const fullName = [firstName, lastName].filter(Boolean).join(" ")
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

  // ----- Delete user -----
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

  // ----- Set password -----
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

  // ----- Add platform admin -----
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

  // ----- Platform-admin lifecycle confirms -----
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

  // ----- Manage site memberships -----
  const openSiteAdmins = (user: AdminUserRow) => {
    // Default the picker to the first site that the target is NOT yet a member of.
    const memberSiteIds = new Set(user.siteMemberships.map((m) => m.siteId))
    const candidate = sitePickerOptions.find((s) => !memberSiteIds.has(s.id))
    setSiteAdmins({
      open: true,
      user,
      pickerSiteId: candidate?.id ?? "",
      pickerRole: "memorial_admin",
      errorMessage: null,
    })
  }

  const closeSiteAdmins = () => setSiteAdmins(initialSiteAdminsState)

  const submitChangeRole = (siteId: string, nextRole: MemorialRole, currentRole: MemorialRole) => {
    if (!siteAdmins.user) return
    if (nextRole === currentRole) return
    const target = siteAdmins.user
    startTransition(async () => {
      const result = await changeUserSiteRoleAsPlatformAdmin({
        siteId,
        targetUserId: target.id,
        role: nextRole,
      })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success("Role updated.")
      router.refresh()
    })
  }

  const submitRemoveSite = (siteId: string) => {
    if (!siteAdmins.user) return
    const target = siteAdmins.user
    startTransition(async () => {
      const result = await removeUserFromSiteAsPlatformAdmin({ siteId, targetUserId: target.id })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success("Removed from memorial.")
      router.refresh()
    })
  }

  const submitAddSite = () => {
    if (!siteAdmins.user) return
    if (!siteAdmins.pickerSiteId) {
      setSiteAdmins((s) => ({ ...s, errorMessage: "Pick a memorial site." }))
      return
    }
    const target = siteAdmins.user
    const siteId = siteAdmins.pickerSiteId
    const role = siteAdmins.pickerRole
    startTransition(async () => {
      const result = await addUserToSiteAsPlatformAdmin({
        siteId,
        targetUserId: target.id,
        role,
      })
      if (!result.ok) {
        setSiteAdmins((s) => ({ ...s, errorMessage: result.error }))
        return
      }
      toast.success(
        result.alreadyMember
          ? "User already had this role."
          : result.previousRole
            ? "Role updated."
            : "Added to memorial.",
      )
      setSiteAdmins((s) => ({ ...s, errorMessage: null }))
      router.refresh()
    })
  }

  // The dialog reads live data from the latest `users` snapshot so that
  // after `router.refresh()` the table inside the dialog reflects the
  // mutation without us having to maintain a parallel state copy.
  const liveSiteAdminsUser = siteAdmins.user
    ? users.find((u) => u.id === siteAdmins.user!.id) ?? siteAdmins.user
    : null
  const liveMemberSiteIds = new Set(
    (liveSiteAdminsUser?.siteMemberships ?? []).map((m) => m.siteId),
  )
  const pickerSites = sitePickerOptions.filter((s) => !liveMemberSiteIds.has(s.id))

  return (
    <TooltipProvider delayDuration={150}>
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>All admins</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">
                Viewing as <span className="font-medium">{viewerIsOwner ? "Platform Owner" : "Platform Admin"}</span>.
                Manage platform-level access and per-memorial-site roles in one place.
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
                Add admin
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loadError ? (
            <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
              Could not load admins: {loadError}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8" />
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center text-muted-foreground">
                        No admins found.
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

                      const isExpanded = expandedId === u.id

                      return (
                        <Fragment key={u.id}>
                        <TableRow
                          className="cursor-pointer hover:bg-muted/40 transition-colors"
                          onClick={() => setExpandedId(isExpanded ? null : u.id)}
                        >
                          <TableCell className="pr-1 text-muted-foreground">
                            {isExpanded
                              ? <ChevronDown className="h-4 w-4" />
                              : <ChevronRight className="h-4 w-4" />}
                          </TableCell>
                          <TableCell className="font-medium">
                            {u.fullName || <span className="text-muted-foreground">—</span>}
                          </TableCell>
                          <TableCell className="font-mono text-xs sm:text-sm">{u.email}</TableCell>
                        </TableRow>
                        {isExpanded && (
                          <TableRow>
                            <TableCell colSpan={3} className="bg-muted/30 px-4 py-4">
                              <div className="flex flex-col gap-4">
                                <div className="grid gap-x-8 gap-y-2 sm:grid-cols-2 lg:grid-cols-3 text-sm">
                                <div>
                                  <span className="text-xs font-medium text-muted-foreground">Platform role</span>
                                  {u.platformRoleLabels.length === 0 ? (
                                    <p className="text-muted-foreground">None</p>
                                  ) : (
                                    <div className="mt-1 flex flex-wrap gap-1">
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
                                </div>
                                <div>
                                  <span className="text-xs font-medium text-muted-foreground">Site memberships</span>
                                  {u.siteMemberships.length === 0 ? (
                                    <p className="text-muted-foreground">None</p>
                                  ) : (
                                    <div className="mt-1 flex flex-wrap gap-1">
                                      {u.siteMemberships.map((m) => (
                                        <Badge key={`${u.id}-${m.siteId}`} variant="secondary">
                                          {m.name}
                                          <span className="ml-1 text-muted-foreground">· {m.roleLabel}</span>
                                        </Badge>
                                      ))}
                                    </div>
                                  )}
                                </div>
                                <div>
                                  <span className="text-xs font-medium text-muted-foreground">Created</span>
                                  <p>{u.createdAt ? format(new Date(u.createdAt), "MMM d, yyyy") : "—"}</p>
                                </div>
                                </div>

                                <div className="flex flex-col gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                                  <div className="flex flex-wrap gap-2">
                                    <Button variant="outline" size="sm" onClick={() => openEditName(u)}>
                                      <Pencil className="mr-1.5 h-3.5 w-3.5" />
                                      Edit name
                                    </Button>
                                    <Button variant="outline" size="sm" onClick={() => openSiteAdmins(u)}>
                                      <Building2 className="mr-1.5 h-3.5 w-3.5" />
                                      Site memberships
                                    </Button>
                                    {isSelf ? (
                                      <Button variant="outline" size="sm" disabled>
                                        <KeyRound className="mr-1.5 h-3.5 w-3.5" />
                                        Set password
                                      </Button>
                                    ) : (
                                      <Button variant="outline" size="sm" onClick={() => openSetPassword(u)}>
                                        <KeyRound className="mr-1.5 h-3.5 w-3.5" />
                                        Set password
                                      </Button>
                                    )}
                                    {lifecycleAction === "make" && (
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={isSelf || !canManageThisTarget || isPending}
                                        onClick={() => {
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
                                        <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                                        Make platform admin
                                      </Button>
                                    )}
                                    {lifecycleAction === "active" && (
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={isSelf || !canManageThisTarget}
                                        onClick={() => setConfirmState({ kind: "suspend", user: u })}
                                      >
                                        <ShieldOff className="mr-1.5 h-3.5 w-3.5" />
                                        Suspend
                                      </Button>
                                    )}
                                    {lifecycleAction === "reinstate" && (
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={isSelf || !canManageThisTarget}
                                        onClick={() => setConfirmState({ kind: "reinstate", user: u })}
                                      >
                                        <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                                        Reinstate
                                      </Button>
                                    )}
                                    {isPlatformAdminTarget && (
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={isSelf || !canManageThisTarget}
                                        className="text-destructive border-destructive/40 hover:bg-destructive/10"
                                        onClick={() => setConfirmState({ kind: "remove", user: u })}
                                      >
                                        <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                                        Remove admin
                                      </Button>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap gap-2 border-t border-border/60 pt-2">
                                    <Button
                                      variant="destructive"
                                      size="sm"
                                      disabled={isSelf || (isPlatformAdminTarget && !canManageThisTarget)}
                                      onClick={() => openDeleteUser(u)}
                                    >
                                      <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                                      Delete user
                                    </Button>
                                  </div>
                                </div>
                              </div>
                            </TableCell>
                          </TableRow>
                        )}
                        </Fragment>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Manage site memberships dialog */}
      <Dialog
        open={siteAdmins.open}
        onOpenChange={(open) => {
          if (!open) closeSiteAdmins()
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserCog className="h-4 w-4" />
              Manage site memberships
            </DialogTitle>
            <DialogDescription>
              {liveSiteAdminsUser ? (
                <>
                  Add, change role, or remove memorial-site memberships for{" "}
                  <span className="font-mono">{liveSiteAdminsUser.email}</span>.
                </>
              ) : null}
            </DialogDescription>
          </DialogHeader>

          {liveSiteAdminsUser ? (
            <div className="space-y-4">
              <div className="overflow-hidden rounded-md border">
                <Table className="w-full table-fixed">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-auto">Memorial</TableHead>
                      <TableHead className="w-[180px]">Role</TableHead>
                      <TableHead className="w-[64px] text-right">
                        <span className="sr-only">Remove</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {liveSiteAdminsUser.siteMemberships.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={3} className="text-center text-muted-foreground">
                          No site memberships yet. Add one below.
                        </TableCell>
                      </TableRow>
                    ) : (
                      liveSiteAdminsUser.siteMemberships.map((m) => (
                        <TableRow key={m.siteId}>
                          <TableCell>
                            <div className="font-medium">{m.name}</div>
                            <div className="text-xs text-muted-foreground font-mono">{m.slug}</div>
                          </TableCell>
                          <TableCell>
                            <Select
                              value={m.role}
                              onValueChange={(value) =>
                                submitChangeRole(m.siteId, value as MemorialRole, m.role)
                              }
                              disabled={isPending}
                            >
                              <SelectTrigger className="h-8">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {ROLE_OPTIONS.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              size="icon"
                              variant="ghost"
                              disabled={isPending}
                              onClick={() => submitRemoveSite(m.siteId)}
                              aria-label={`Remove from ${m.name}`}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              <div className="rounded-md border bg-muted/40 p-3">
                <p className="mb-2 text-sm font-medium">Add a memorial site membership</p>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <div className="flex-1">
                    <Label className="text-xs">Memorial</Label>
                    <Select
                      value={siteAdmins.pickerSiteId}
                      onValueChange={(value) =>
                        setSiteAdmins((s) => ({ ...s, pickerSiteId: value, errorMessage: null }))
                      }
                      disabled={isPending || pickerSites.length === 0}
                    >
                      <SelectTrigger>
                        <SelectValue
                          placeholder={
                            pickerSites.length === 0
                              ? "No additional memorials available"
                              : "Pick a memorial..."
                          }
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {pickerSites.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.displayName}
                            {s.suspended ? " (suspended)" : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="w-full sm:w-[180px]">
                    <Label className="text-xs">Role</Label>
                    <Select
                      value={siteAdmins.pickerRole}
                      onValueChange={(value) =>
                        setSiteAdmins((s) => ({ ...s, pickerRole: value as MemorialRole }))
                      }
                      disabled={isPending}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ROLE_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button
                    type="button"
                    onClick={submitAddSite}
                    disabled={isPending || !siteAdmins.pickerSiteId}
                  >
                    <Plus className="mr-1 h-4 w-4" />
                    Add
                  </Button>
                </div>
                {siteAdmins.errorMessage ? (
                  <p className="mt-2 text-xs text-destructive">{siteAdmins.errorMessage}</p>
                ) : null}
              </div>
            </div>
          ) : null}

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Done
              </Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="edit-user-first-name">First name</Label>
              <Input
                id="edit-user-first-name"
                value={editNameState.firstName}
                maxLength={60}
                autoFocus
                onChange={(e) =>
                  setEditNameState((s) => ({ ...s, firstName: e.target.value, errorMessage: null }))
                }
                placeholder="e.g. Ada"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-user-last-name">Last name</Label>
              <Input
                id="edit-user-last-name"
                value={editNameState.lastName}
                maxLength={60}
                onChange={(e) =>
                  setEditNameState((s) => ({ ...s, lastName: e.target.value, errorMessage: null }))
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !isPending) {
                    e.preventDefault()
                    submitEditName()
                  }
                }}
                placeholder="e.g. Lovelace"
              />
            </div>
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
