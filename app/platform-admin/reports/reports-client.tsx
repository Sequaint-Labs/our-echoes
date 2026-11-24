"use client"

import { useMemo, useState, useTransition } from "react"
import Link from "next/link"
import { formatDistanceToNow } from "date-fns"
import { AlertTriangle, ExternalLink, Lock, ShieldAlert, Unlock } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { LoadingButton } from "@/components/loading/loading-button"
import { updatePlatformReportStatusAction } from "./actions"
import { placeSiteDisputeHold, releaseSiteDisputeHold } from "../sites/actions"

export type PlatformReportQueueRow = {
  id: string
  kind: "abuse_report" | "feedback"
  category: string
  siteId: string | null
  siteSlug: string | null
  siteName: string | null
  siteDisputeHoldAt: string | null
  siteDisputeHoldReason: string | null
  sitePublishedAt: string | null
  contentType: string | null
  contentId: string | null
  reporterEmail: string | null
  message: string
  pageUrl: string | null
  isUrgent: boolean
  metadata: Record<string, unknown>
  status: "open" | "investigating" | "resolved" | "dismissed"
  resolutionNote: string | null
  resolvedAt: string | null
  createdAt: string
}

type KindFilter = "all" | "abuse" | "shield" | "feedback"
type StatusFilter = "active" | "open" | "investigating" | "resolved" | "dismissed" | "all"

const CATEGORY_LABELS: Record<string, string> = {
  living_person_or_fake: "Living person / fake memorial",
  unauthorized_family_dispute: "Family dispute",
  harassment_or_abuse: "Harassment / defamation",
  copyright_or_illegal: "Illegal / copyrighted media",
  shield_quarantine: "Moderation Shield",
  quota_extension_request: "Storage quota request",
  bug: "Bug report",
  suggestion: "Suggestion",
  other: "Other",
}

function isShieldReport(row: PlatformReportQueueRow): boolean {
  return row.category === "shield_quarantine" || row.metadata?.source === "moderation_shield"
}

function statusBadge(status: PlatformReportQueueRow["status"]) {
  if (status === "open") {
    return <Badge variant="destructive">Open</Badge>
  }
  if (status === "investigating") {
    return (
      <Badge variant="outline" className="border-amber-500/60 text-amber-700 dark:text-amber-400">
        Investigating
      </Badge>
    )
  }
  if (status === "resolved") {
    return <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">Resolved</Badge>
  }
  return <Badge variant="secondary">Dismissed</Badge>
}

export function PlatformReportsClient({
  initialReports,
  loadError,
}: {
  initialReports: PlatformReportQueueRow[]
  loadError?: string | null
}) {
  const [reports, setReports] = useState<PlatformReportQueueRow[]>(initialReports)
  const [kindFilter, setKindFilter] = useState<KindFilter>("all")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active")
  const [draftStatus, setDraftStatus] = useState<Record<string, PlatformReportQueueRow["status"]>>({})
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({})
  const [savingId, setSavingId] = useState<string | null>(null)
  const [holdDialog, setHoldDialog] = useState<{
    open: boolean
    mode: "place" | "release"
    siteId: string
    siteSlug: string
    reason: string
  }>({ open: false, mode: "place", siteId: "", siteSlug: "", reason: "" })
  const [isPending, startTransition] = useTransition()

  const filtered = useMemo(() => {
    return reports.filter((row) => {
      const shield = isShieldReport(row)
      if (kindFilter === "abuse" && (row.kind !== "abuse_report" || shield)) return false
      if (kindFilter === "shield" && !shield) return false
      if (kindFilter === "feedback" && row.kind !== "feedback") return false

      if (statusFilter === "active") {
        return row.status === "open" || row.status === "investigating"
      }
      if (statusFilter !== "all" && row.status !== statusFilter) {
        return false
      }
      return true
    })
  }, [reports, kindFilter, statusFilter])

  const counts = useMemo(() => {
    let openCount = 0
    let urgentOpenCount = 0
    let shieldCount = 0
    for (const r of reports) {
      if (r.status === "open" || r.status === "investigating") {
        openCount += 1
        if (r.isUrgent) urgentOpenCount += 1
      }
      if (isShieldReport(r)) shieldCount += 1
    }
    return { openCount, urgentOpenCount, shieldCount }
  }, [reports])

  const handleSaveReport = (row: PlatformReportQueueRow) => {
    const nextStatus = draftStatus[row.id] ?? row.status
    const nextNote = draftNotes[row.id] ?? row.resolutionNote ?? ""
    setSavingId(row.id)
    startTransition(async () => {
      const res = await updatePlatformReportStatusAction({
        reportId: row.id,
        status: nextStatus,
        resolutionNote: nextNote.trim() || null,
      })
      setSavingId(null)
      if (!res.ok) {
        toast.error(res.error)
        return
      }
      setReports((prev) =>
        prev.map((item) =>
          item.id === row.id
            ? {
                ...item,
                status: nextStatus,
                resolutionNote: nextNote.trim() || null,
              }
            : item,
        ),
      )
      toast.success("Report updated")
    })
  }

  const handleConfirmDisputeHold = () => {
    if (!holdDialog.siteId) return
    if (holdDialog.mode === "place" && !holdDialog.reason.trim()) {
      toast.error("Please enter a reason for the dispute hold.")
      return
    }
    startTransition(async () => {
      if (holdDialog.mode === "place") {
        const res = await placeSiteDisputeHold({
          siteId: holdDialog.siteId,
          reason: holdDialog.reason.trim(),
        })
        if (!res.ok) {
          toast.error(res.error)
          return
        }
        const nowIso = new Date().toISOString()
        setReports((prev) =>
          prev.map((r) =>
            r.siteId === holdDialog.siteId
              ? { ...r, siteDisputeHoldAt: nowIso, siteDisputeHoldReason: holdDialog.reason.trim() }
              : r,
          ),
        )
        toast.success(`Dispute hold placed on ${holdDialog.siteSlug || holdDialog.siteId}`)
      } else {
        const res = await releaseSiteDisputeHold({
          siteId: holdDialog.siteId,
          note: holdDialog.reason.trim() || null,
        })
        if (!res.ok) {
          toast.error(res.error)
          return
        }
        setReports((prev) =>
          prev.map((r) =>
            r.siteId === holdDialog.siteId
              ? { ...r, siteDisputeHoldAt: null, siteDisputeHoldReason: null }
              : r,
          ),
        )
        toast.success(`Dispute hold released on ${holdDialog.siteSlug || holdDialog.siteId}`)
      }
      setHoldDialog({ open: false, mode: "place", siteId: "", siteSlug: "", reason: "" })
    })
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg">
              {counts.openCount} active report{counts.openCount === 1 ? "" : "s"}
              {counts.urgentOpenCount > 0 ? ` (${counts.urgentOpenCount} urgent)` : ""}
            </CardTitle>
            <CardDescription>
              Showing {filtered.length} of {reports.length} recent items · {counts.shieldCount} Moderation Shield
              alerts
            </CardDescription>
          </div>
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
            <SelectTrigger className="w-48" aria-label="Filter by status">
              <SelectValue placeholder="Status filter" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Open &amp; Investigating</SelectItem>
              <SelectItem value="open">Open only</SelectItem>
              <SelectItem value="investigating">Investigating</SelectItem>
              <SelectItem value="resolved">Resolved</SelectItem>
              <SelectItem value="dismissed">Dismissed</SelectItem>
              <SelectItem value="all">All statuses</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Tabs value={kindFilter} onValueChange={(v) => setKindFilter(v as KindFilter)} className="pt-2">
          <TabsList className="grid h-auto w-full grid-cols-4 sm:w-auto sm:inline-grid">
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="abuse">Abuse Reports</TabsTrigger>
            <TabsTrigger value="shield">Moderation Shield</TabsTrigger>
            <TabsTrigger value="feedback">Feedback</TabsTrigger>
          </TabsList>
        </Tabs>
      </CardHeader>
      <CardContent className="space-y-4">
        {loadError ? (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
            Failed to load platform_reports: {loadError}
          </div>
        ) : null}

        {filtered.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No items match the current filter.
          </p>
        ) : (
          <div className="space-y-4">
            {filtered.map((row) => {
              const shield = isShieldReport(row)
              const currentStatus = draftStatus[row.id] ?? row.status
              const currentNote = draftNotes[row.id] ?? row.resolutionNote ?? ""
              const hasSiteHold = Boolean(row.siteDisputeHoldAt)

              return (
                <Card key={row.id} className={row.isUrgent ? "border-amber-500/50" : undefined}>
                  <CardContent className="space-y-3 pt-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {row.isUrgent ? (
                          <Badge className="bg-amber-600 text-white hover:bg-amber-600">
                            <AlertTriangle className="mr-1 h-3 w-3" /> Urgent
                          </Badge>
                        ) : null}
                        {shield ? (
                          <Badge variant="outline" className="border-purple-500/60 text-purple-700 dark:text-purple-300">
                            <ShieldAlert className="mr-1 h-3 w-3" /> Shield
                          </Badge>
                        ) : null}
                        <Badge variant="secondary">
                          {CATEGORY_LABELS[row.category] ?? row.category}
                        </Badge>
                        {statusBadge(row.status)}
                        {hasSiteHold ? (
                          <Badge variant="outline" className="border-indigo-500/60 text-indigo-700 dark:text-indigo-300">
                            <Lock className="mr-1 h-3 w-3" /> Dispute hold active
                          </Badge>
                        ) : null}
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(row.createdAt), { addSuffix: true })}
                      </span>
                    </div>

                    <p className="whitespace-pre-wrap rounded-md bg-muted/40 p-3 text-sm leading-relaxed text-foreground">
                      {row.message}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      {row.siteId ? (
                        <span>
                          Site:{" "}
                          <Link
                            href={`/platform-admin/sites/${row.siteId}`}
                            className="font-mono underline hover:text-primary"
                          >
                            {row.siteSlug || row.siteId}
                          </Link>
                          {row.siteName ? ` (${row.siteName})` : ""}
                        </span>
                      ) : null}
                      {row.contentType && row.contentId ? (
                        <span>
                          Target: <span className="font-mono">{row.contentType}:{row.contentId}</span>
                        </span>
                      ) : null}
                      {row.reporterEmail ? (
                        <span>Reporter: {row.reporterEmail}</span>
                      ) : (
                        <span>Reporter: anonymous</span>
                      )}
                      {(() => {
                        const safeHref = (() => {
                          if (!row.pageUrl) return null
                          const trimmed = row.pageUrl.trim()
                          if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed
                          try {
                            const parsed = new URL(trimmed)
                            return parsed.protocol === "http:" || parsed.protocol === "https:"
                              ? parsed.toString()
                              : null
                          } catch {
                            return null
                          }
                        })()
                        return safeHref ? (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 underline hover:text-primary"
                          >
                            Source URL <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : null
                      })()}
                    </div>

                    <div className="grid gap-3 border-t border-border/60 pt-3 md:grid-cols-[180px_1fr_auto] md:items-end">
                      <div className="space-y-1">
                        <Label htmlFor={`status-${row.id}`} className="text-xs">
                          Status
                        </Label>
                        <Select
                          value={currentStatus}
                          onValueChange={(value) =>
                            setDraftStatus((prev) => ({
                              ...prev,
                              [row.id]: value as PlatformReportQueueRow["status"],
                            }))
                          }
                        >
                          <SelectTrigger id={`status-${row.id}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="open">Open</SelectItem>
                            <SelectItem value="investigating">Investigating</SelectItem>
                            <SelectItem value="resolved">Resolved</SelectItem>
                            <SelectItem value="dismissed">Dismissed</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor={`note-${row.id}`} className="text-xs">
                          Resolution / internal note
                        </Label>
                        <Textarea
                          id={`note-${row.id}`}
                          rows={2}
                          value={currentNote}
                          onChange={(e) =>
                            setDraftNotes((prev) => ({ ...prev, [row.id]: e.target.value }))
                          }
                          placeholder="Internal review notes, takedown reference, or next-of-kin verification status..."
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {row.siteId ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setHoldDialog({
                                open: true,
                                mode: hasSiteHold ? "release" : "place",
                                siteId: row.siteId!,
                                siteSlug: row.siteSlug ?? row.siteId!,
                                reason: row.siteDisputeHoldReason ?? "",
                              })
                            }
                          >
                            {hasSiteHold ? (
                              <>
                                <Unlock className="mr-1.5 h-3.5 w-3.5" /> Release hold
                              </>
                            ) : (
                              <>
                                <Lock className="mr-1.5 h-3.5 w-3.5" /> Dispute hold
                              </>
                            )}
                          </Button>
                        ) : null}

                        <LoadingButton
                          type="button"
                          size="sm"
                          loading={isPending && savingId === row.id}
                          loadingText="Saving..."
                          onClick={() => handleSaveReport(row)}
                        >
                          Save
                        </LoadingButton>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </CardContent>

      <Dialog
        open={holdDialog.open}
        onOpenChange={(open) => {
          if (!open) setHoldDialog({ open: false, mode: "place", siteId: "", siteSlug: "", reason: "" })
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {holdDialog.mode === "place" ? "Place Dispute Hold (Freeze Edits)" : "Release Dispute Hold"}
            </DialogTitle>
            <DialogDescription>
              {holdDialog.mode === "place" ? (
                <>
                  Approved memories on <span className="font-mono">{holdDialog.siteSlug}</span> remain online,
                  while Memorial Admins are temporarily prevented from removing members, unpublishing, deleting,
                  or changing privacy settings during next-of-kin verification.
                </>
              ) : (
                <>
                  Restore normal stewardship and editing controls for{" "}
                  <span className="font-mono">{holdDialog.siteSlug}</span>.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="reports-hold-reason">
              {holdDialog.mode === "place" ? "Reason (required)" : "Release note (optional)"}
            </Label>
            <Textarea
              id="reports-hold-reason"
              rows={3}
              value={holdDialog.reason}
              onChange={(e) => setHoldDialog((s) => ({ ...s, reason: e.target.value }))}
              placeholder={
                holdDialog.mode === "place"
                  ? "Next-of-kin verification pending or active family dispute..."
                  : "Resolution summary..."
              }
              autoFocus
            />
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost">Cancel</Button>
            </DialogClose>
            <LoadingButton
              loading={isPending}
              loadingText={holdDialog.mode === "place" ? "Freezing..." : "Releasing..."}
              onClick={handleConfirmDisputeHold}
            >
              {holdDialog.mode === "place" ? "Freeze edits" : "Release hold"}
            </LoadingButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
