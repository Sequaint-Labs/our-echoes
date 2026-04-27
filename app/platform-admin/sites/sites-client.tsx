"use client"

import Link from "next/link"
import { useMemo, useState, useTransition } from "react"
import {
  AlertTriangle,
  ArrowUpRight,
  MoreHorizontal,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Users,
} from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

import {
  cancelSiteSoftDelete,
  hardPurgeSite,
  reinstateSite,
  softDeleteSite,
  suspendSite,
} from "./actions"

export type PlatformSiteRow = {
  id: string
  slug: string
  /**
   * Internal label from `public.sites.name`, set once at creation. Retained
   * for ops/audit identification; not the user-facing name.
   */
  name: string | null
  /**
   * User-facing memorial name, resolved server-side from
   * `site_settings.memorial_name` with fallbacks (same source as the public
   * site, About page, and emails).
   */
  memorialName: string
  createdAt: string
  isActive: boolean
  suspendedAt: string | null
  suspensionReason: string | null
  deletedAt: string | null
  scheduledPurgeAt: string | null
  counts: {
    media: number
    messages: number
    contributors: number
  }
}

type Status = "active" | "suspended" | "pending-deletion" | "inactive"

function statusOf(row: PlatformSiteRow): Status {
  if (row.deletedAt) return "pending-deletion"
  if (row.suspendedAt) return "suspended"
  if (!row.isActive) return "inactive"
  return "active"
}

function StatusBadge({ status }: { status: Status }) {
  if (status === "active") {
    return <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">Active</Badge>
  }
  if (status === "suspended") {
    return (
      <Badge variant="outline" className="border-amber-500/60 text-amber-700 dark:text-amber-400">
        Suspended
      </Badge>
    )
  }
  if (status === "pending-deletion") {
    return (
      <Badge variant="outline" className="border-destructive/60 text-destructive">
        Pending deletion
      </Badge>
    )
  }
  return (
    <Badge variant="outline" className="text-muted-foreground">
      Inactive
    </Badge>
  )
}

type SuspendState = { open: boolean; row: PlatformSiteRow | null; reason: string }
type ConfirmState = { open: boolean; row: PlatformSiteRow | null; kind: "reinstate" | "cancel-delete" }
type DeleteState = {
  open: boolean
  row: PlatformSiteRow | null
  step: 1 | 2
  slug: string
  graceDays: number
}
type PurgeState = { open: boolean; row: PlatformSiteRow | null; slug: string }

export function PlatformSitesClient({ rows }: { rows: PlatformSiteRow[] }) {
  const [suspend, setSuspend] = useState<SuspendState>({ open: false, row: null, reason: "" })
  const [confirm, setConfirm] = useState<ConfirmState>({ open: false, row: null, kind: "reinstate" })
  const [del, setDel] = useState<DeleteState>({
    open: false,
    row: null,
    step: 1,
    slug: "",
    graceDays: 7,
  })
  const [purge, setPurge] = useState<PurgeState>({ open: false, row: null, slug: "" })
  const [isPending, startTransition] = useTransition()

  const sortedRows = useMemo(() => rows, [rows])

  const submitSuspend = () => {
    if (!suspend.row) return
    const row = suspend.row
    const reason = suspend.reason.trim() || null
    startTransition(async () => {
      const result = await suspendSite({ siteId: row.id, reason })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(`Suspended ${row.slug}`)
      setSuspend({ open: false, row: null, reason: "" })
    })
  }

  const submitConfirm = () => {
    if (!confirm.row) return
    const row = confirm.row
    const kind = confirm.kind
    startTransition(async () => {
      const result = kind === "reinstate"
        ? await reinstateSite({ siteId: row.id })
        : await cancelSiteSoftDelete({ siteId: row.id })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(kind === "reinstate" ? `Reinstated ${row.slug}` : `Cancelled deletion of ${row.slug}`)
      setConfirm({ open: false, row: null, kind: "reinstate" })
    })
  }

  const submitDelete = () => {
    if (!del.row) return
    const row = del.row
    if (del.slug !== row.slug) {
      toast.error("Slug confirmation does not match.")
      return
    }
    const graceMs = Math.max(0, del.graceDays) * 24 * 60 * 60 * 1000
    startTransition(async () => {
      const result = await softDeleteSite({
        siteId: row.id,
        slugConfirmation: del.slug,
        gracePeriodMs: graceMs,
      })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success(`Scheduled ${row.slug} for purge`)
      setDel({ open: false, row: null, step: 1, slug: "", graceDays: 7 })
    })
  }

  const submitPurge = () => {
    if (!purge.row) return
    const row = purge.row
    if (purge.slug !== row.slug) {
      toast.error("Slug confirmation does not match.")
      return
    }
    startTransition(async () => {
      const result = await hardPurgeSite({ siteId: row.id, slugConfirmation: purge.slug })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      const removed = "storageObjectsRemoved" in result ? result.storageObjectsRemoved ?? 0 : 0
      toast.success(`Purged ${row.slug}. Removed ${removed} storage object(s).`)
      setPurge({ open: false, row: null, slug: "" })
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{rows.length} memorial{rows.length === 1 ? "" : "s"}</CardTitle>
        <CardDescription>Sorted by most recently created.</CardDescription>
      </CardHeader>
      <CardContent>
        {sortedRows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No memorial sites yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2 pr-4 font-medium">Memorial</th>
                  <th className="py-2 pr-4 font-medium">Internal label</th>
                  <th className="py-2 pr-4 font-medium">Subdomain</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 pr-4 font-medium">Counts</th>
                  <th className="py-2 pr-4 font-medium">Created</th>
                  <th className="py-2 pr-4 font-medium" />
                </tr>
              </thead>
              <tbody>
                {sortedRows.map((row) => {
                  const created = new Date(row.createdAt).toLocaleDateString()
                  const status = statusOf(row)
                  return (
                    <tr key={row.id} className="border-b border-border/60 last:border-b-0">
                      <td className="py-3 pr-4 font-medium text-foreground">
                        {row.memorialName}
                      </td>
                      <td className="py-3 pr-4 text-xs text-muted-foreground">
                        {row.name ?? <span className="italic">(unset)</span>}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-muted-foreground">
                        {row.slug}.OurEchoes.org
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        <div className="flex flex-col gap-1">
                          <StatusBadge status={status} />
                          {status === "suspended" && row.suspensionReason ? (
                            <span className="text-muted-foreground text-[11px]">
                              {row.suspensionReason}
                            </span>
                          ) : null}
                          {status === "pending-deletion" && row.scheduledPurgeAt ? (
                            <span className="text-muted-foreground text-[11px]">
                              purge {new Date(row.scheduledPurgeAt).toLocaleString()}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs text-muted-foreground whitespace-nowrap">
                        {row.counts.media} media · {row.counts.messages} msgs · {row.counts.contributors} ppl
                      </td>
                      <td className="py-3 pr-4 text-xs text-muted-foreground">{created}</td>
                      <td className="py-3 pr-4">
                        <div className="flex items-center justify-end gap-2">
                          <Button asChild variant="outline" size="sm">
                            <Link href={`/?site=${row.slug}`}>
                              View
                              <ArrowUpRight className="ml-1 h-3 w-3" />
                            </Link>
                          </Button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button size="icon" variant="ghost" aria-label="Row actions">
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56">
                              <DropdownMenuItem asChild>
                                <Link href={`/platform-admin/sites/${row.id}`}>
                                  <Users className="mr-2 h-4 w-4" />
                                  Manage members
                                </Link>
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              {status === "suspended" ? (
                                <DropdownMenuItem
                                  onSelect={() => setConfirm({ open: true, row, kind: "reinstate" })}
                                >
                                  <Play className="mr-2 h-4 w-4" />
                                  Reinstate
                                </DropdownMenuItem>
                              ) : status === "active" ? (
                                <DropdownMenuItem
                                  onSelect={() => setSuspend({ open: true, row, reason: "" })}
                                >
                                  <Pause className="mr-2 h-4 w-4" />
                                  Suspend
                                </DropdownMenuItem>
                              ) : null}

                              {status === "pending-deletion" ? (
                                <DropdownMenuItem
                                  onSelect={() => setConfirm({ open: true, row, kind: "cancel-delete" })}
                                >
                                  <RotateCcw className="mr-2 h-4 w-4" />
                                  Cancel deletion
                                </DropdownMenuItem>
                              ) : null}

                              <DropdownMenuSeparator />

                              {status !== "pending-deletion" ? (
                                <DropdownMenuItem
                                  className="text-destructive focus:text-destructive"
                                  onSelect={() =>
                                    setDel({ open: true, row, step: 1, slug: "", graceDays: 7 })
                                  }
                                >
                                  <Trash2 className="mr-2 h-4 w-4" />
                                  Soft delete...
                                </DropdownMenuItem>
                              ) : (
                                <DropdownMenuItem
                                  className="text-destructive focus:text-destructive"
                                  onSelect={() => setPurge({ open: true, row, slug: "" })}
                                >
                                  <ShieldAlert className="mr-2 h-4 w-4" />
                                  Purge now...
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>

      {/* Suspend dialog */}
      <Dialog
        open={suspend.open}
        onOpenChange={(open) => (open ? null : setSuspend({ open: false, row: null, reason: "" }))}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pause className="h-4 w-4" /> Suspend memorial
            </DialogTitle>
            <DialogDescription>
              {suspend.row ? (
                <>
                  Takes <span className="font-mono">{suspend.row.slug}</span> offline. Visitors will see a
                  &quot;memorial unavailable&quot; page. Members and platform admins keep access.
                </>
              ) : null}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="suspend-reason">Reason (optional)</Label>
            <Textarea
              id="suspend-reason"
              value={suspend.reason}
              onChange={(e) => setSuspend((s) => ({ ...s, reason: e.target.value }))}
              placeholder="Recorded in the audit log; kept private from visitors."
              rows={3}
            />
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost">Cancel</Button>
            </DialogClose>
            <Button onClick={submitSuspend} disabled={isPending}>
              {isPending ? "Suspending..." : "Suspend"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm reinstate / cancel-delete */}
      <AlertDialog
        open={confirm.open}
        onOpenChange={(open) => (open ? null : setConfirm({ open: false, row: null, kind: "reinstate" }))}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm.kind === "reinstate" ? "Reinstate memorial?" : "Cancel scheduled deletion?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm.row ? (
                <>
                  {confirm.kind === "reinstate" ? "Brings " : "Stops the purge for "}
                  <span className="font-mono">{confirm.row.slug}</span>
                  {confirm.kind === "reinstate" ? " back online for visitors." : " and restores it for visitors."}
                </>
              ) : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={submitConfirm} disabled={isPending}>
              {confirm.kind === "reinstate" ? "Reinstate" : "Cancel deletion"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Soft delete dialog (typed slug + grace period) */}
      <Dialog
        open={del.open}
        onOpenChange={(open) =>
          open ? null : setDel({ open: false, row: null, step: 1, slug: "", graceDays: 7 })
        }
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-4 w-4" /> Soft delete memorial
            </DialogTitle>
            <DialogDescription>
              {del.row ? (
                <>
                  This schedules <span className="font-mono">{del.row.slug}</span> for permanent deletion.
                  All <strong>{del.row.counts.media}</strong> media,{" "}
                  <strong>{del.row.counts.messages}</strong> messages, and{" "}
                  <strong>{del.row.counts.contributors}</strong> member records will be removed when the
                  grace period ends. The site is hidden immediately.
                </>
              ) : null}
            </DialogDescription>
          </DialogHeader>
          {del.step === 1 ? (
            <div className="space-y-3">
              <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">
                You can cancel during the grace period and restore the site. After the purge runs the data is
                gone forever.
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="grace-days">Grace period (days)</Label>
                <Input
                  id="grace-days"
                  type="number"
                  min={0}
                  max={90}
                  value={del.graceDays}
                  onChange={(e) =>
                    setDel((s) => ({ ...s, graceDays: Math.max(0, Number(e.target.value) || 0) }))
                  }
                />
                <p className="text-xs text-muted-foreground">
                  0 = scheduled for immediate purge as soon as you press Purge now from the kebab menu.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="confirm-slug">
                Type <span className="font-mono">{del.row?.slug}</span> to confirm
              </Label>
              <Input
                id="confirm-slug"
                value={del.slug}
                onChange={(e) => setDel((s) => ({ ...s, slug: e.target.value }))}
                placeholder={del.row?.slug ?? ""}
                autoFocus
              />
            </div>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost">Cancel</Button>
            </DialogClose>
            {del.step === 1 ? (
              <Button variant="destructive" onClick={() => setDel((s) => ({ ...s, step: 2 }))}>
                Continue
              </Button>
            ) : (
              <Button
                variant="destructive"
                onClick={submitDelete}
                disabled={isPending || del.slug !== del.row?.slug}
              >
                {isPending ? "Scheduling..." : "Soft delete"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Hard purge dialog */}
      <Dialog
        open={purge.open}
        onOpenChange={(open) => (open ? null : setPurge({ open: false, row: null, slug: "" }))}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <ShieldAlert className="h-4 w-4" /> Purge memorial NOW
            </DialogTitle>
            <DialogDescription>
              {purge.row ? (
                <>
                  Permanently deletes <span className="font-mono">{purge.row.slug}</span> and all dependent
                  data + storage. This bypasses the grace period and cannot be undone.
                </>
              ) : null}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="purge-slug">
              Type <span className="font-mono">{purge.row?.slug}</span> to confirm
            </Label>
            <Input
              id="purge-slug"
              value={purge.slug}
              onChange={(e) => setPurge((s) => ({ ...s, slug: e.target.value }))}
              placeholder={purge.row?.slug ?? ""}
              autoFocus
            />
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost">Cancel</Button>
            </DialogClose>
            <Button
              variant="destructive"
              onClick={submitPurge}
              disabled={isPending || purge.slug !== purge.row?.slug}
            >
              {isPending ? "Purging..." : "Purge forever"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
