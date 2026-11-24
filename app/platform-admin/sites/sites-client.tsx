"use client"

import Link from "next/link"
import { Fragment, useMemo, useState, useTransition, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import {
  AlertTriangle,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Lock,
  Mail,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Unlock,
  Users,
} from "lucide-react"
import { toast } from "sonner"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { formatDistanceToNow } from "date-fns"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { LoadingButton } from "@/components/loading/loading-button"
import { SectionLoadingSkeleton } from "@/components/loading/section-loading-skeleton"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  AlertDialog,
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { buildSitesHref } from "./query-params.mjs"

import {
  cancelSiteSoftDelete,
  hardPurgeSite,
  placeSiteDisputeHold,
  previewSetupReminderAction,
  reinstateSite,
  releaseSiteDisputeHold,
  sendSetupReminderAction,
  softDeleteSite,
  suspendSite,
} from "./actions"
import type { SetupReminderPreview } from "./actions"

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
  lastModifiedAt: string
  isActive: boolean
  suspendedAt: string | null
  suspensionReason: string | null
  deletedAt: string | null
  scheduledPurgeAt: string | null
  publishedAt: string | null
  disputeHoldAt: string | null
  disputeHoldReason: string | null
  adminUrl: string
  counts: {
    media: number
    messages: number
    contributors: number
  }
  completeness: number
  completenessSteps: { label: string; done: boolean; weight: number }[]
  lastAdminActivityAt: string | null
  reminderSentAt: string | null
}

type SiteFilterStatus = "all" | "active" | "suspended" | "deleted" | "unpublished"
type SiteHealthFilter = "all" | "low" | "medium" | "high"
type SiteSortOption = "created" | "activity_asc" | "activity_desc"
type Status = "active" | "suspended" | "pending-deletion" | "inactive" | "unpublished"

function statusOf(row: PlatformSiteRow): Status {
  if (row.deletedAt) return "pending-deletion"
  if (row.suspendedAt) return "suspended"
  if (!row.publishedAt) return "unpublished"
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
  if (status === "unpublished") {
    return (
      <Badge variant="outline" className="border-sky-500/60 text-sky-700 dark:text-sky-400">
        Draft
      </Badge>
    )
  }
  return (
    <Badge variant="outline" className="text-muted-foreground">
      Inactive
    </Badge>
  )
}

function HealthBadge({ score, steps }: { score: number; steps: { label: string; done: boolean; weight: number }[] }) {
  const badge = score > 70 ? (
    <Badge className="bg-emerald-600 text-white">{score}%</Badge>
  ) : score >= 30 ? (
    <Badge variant="outline" className="border-amber-500/60 text-amber-700">{score}%</Badge>
  ) : (
    <Badge variant="outline" className="border-destructive/60 text-destructive">{score}%</Badge>
  )

  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="cursor-default">{badge}</span>
        </TooltipTrigger>
        <TooltipContent side="bottom" align="start" className="w-72 p-3">
          <p className="mb-2 text-xs font-semibold">Setup completeness</p>
          <ul className="space-y-1.5">
            {steps.map((s) => (
              <li key={s.label} className="flex items-start gap-2 text-xs leading-snug">
                <span className="mt-px shrink-0 w-3 text-center">{s.done ? "✓" : "○"}</span>
                <span className={s.done ? "" : "opacity-50"}>
                  {s.label} ({s.weight}%)
                </span>
              </li>
            ))}
          </ul>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}

function formatRelativeActivity(dateStr: string | null): string {
  if (!dateStr) return "No activity"
  return formatDistanceToNow(new Date(dateStr), { addSuffix: true })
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
type DisputeHoldState = {
  open: boolean
  mode: "place" | "release"
  row: PlatformSiteRow | null
  reason: string
}
type ReminderState = {
  open: boolean
  row: PlatformSiteRow | null
  loading: boolean
  sending: boolean
  preview: SetupReminderPreview | null
  editedBody: string
}

export function PlatformSitesClient({
  rows,
  totalCount,
  hasMore,
  page,
  query,
  status,
  health,
  sort,
}: {
  rows: PlatformSiteRow[]
  totalCount: number
  hasMore: boolean
  page: number
  query: string
  status: SiteFilterStatus
  health: SiteHealthFilter
  sort: SiteSortOption
}) {
  const router = useRouter()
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
  const [disputeHold, setDisputeHold] = useState<DisputeHoldState>({
    open: false,
    mode: "place",
    row: null,
    reason: "",
  })
  const [reminder, setReminder] = useState<ReminderState>({
    open: false, row: null, loading: false, sending: false, preview: null, editedBody: "",
  })
  const [isPending, startTransition] = useTransition()
  const [isNavigating, startNavigationTransition] = useTransition()
  const [navigationLabel, setNavigationLabel] = useState("Refreshing results...")
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [queryDraft, setQueryDraft] = useState(query)
  const [statusDraft, setStatusDraft] = useState<SiteFilterStatus>(status)
  const [healthDraft, setHealthDraft] = useState<SiteHealthFilter>(health)
  const [sortDraft, setSortDraft] = useState<SiteSortOption>(sort)

  const sortedRows = useMemo(() => rows, [rows])

  const navigateTo = (href: string, label: string) => {
    setNavigationLabel(label)
    startNavigationTransition(() => {
      router.push(href)
    })
  }

  const applyFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const href = buildSitesHref(
      {
        query,
        status,
        health,
        sort,
        page,
      },
      {
        query: queryDraft.trim(),
        status: statusDraft,
        health: healthDraft,
        sort: sortDraft,
      },
      ["page"],
    )
    navigateTo(href, "Applying filters...")
  }

  const clearFiltersHref = buildSitesHref(
    {
      query,
      status,
      health,
      sort,
      page,
    },
    {
      query: "",
      status: "all",
      health: "all",
      sort: "created",
    },
    ["page"],
  )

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

  const submitDisputeHold = () => {
    if (!disputeHold.row) return
    const row = disputeHold.row
    if (disputeHold.mode === "place" && !disputeHold.reason.trim()) {
      toast.error("Please enter a reason for the dispute hold.")
      return
    }
    startTransition(async () => {
      if (disputeHold.mode === "place") {
        const result = await placeSiteDisputeHold({
          siteId: row.id,
          reason: disputeHold.reason.trim(),
        })
        if (!result.ok) {
          toast.error(result.error)
          return
        }
        toast.success(`Placed dispute hold on ${row.slug}`)
      } else {
        const result = await releaseSiteDisputeHold({
          siteId: row.id,
          note: disputeHold.reason.trim() || null,
        })
        if (!result.ok) {
          toast.error(result.error)
          return
        }
        toast.success(`Released dispute hold on ${row.slug}`)
      }
      setDisputeHold({ open: false, mode: "place", row: null, reason: "" })
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{totalCount} memorial{totalCount === 1 ? "" : "s"}</CardTitle>
        <CardDescription>
          Filter by slug, label, and lifecycle status. Showing {rows.length} on this page.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={applyFilters}
          className="mb-4 flex flex-wrap items-end gap-3"
          aria-busy={isNavigating}
        >
          <Input
            value={queryDraft}
            onChange={(event) => setQueryDraft(event.target.value)}
            placeholder="Search site name or slug"
            aria-label="Search by site name or slug"
            className="w-full max-w-xs"
          />
          <Select value={statusDraft} onValueChange={(value) => setStatusDraft(value as SiteFilterStatus)}>
            <SelectTrigger aria-label="Filter by status">
              <SelectValue placeholder="Filter status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="suspended">Suspended</SelectItem>
              <SelectItem value="deleted">Deleted</SelectItem>
              <SelectItem value="unpublished">Draft / Unpublished</SelectItem>
            </SelectContent>
          </Select>
          <Select value={healthDraft} onValueChange={(value) => setHealthDraft(value as SiteHealthFilter)}>
            <SelectTrigger aria-label="Filter by health">
              <SelectValue placeholder="Health" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All health</SelectItem>
              <SelectItem value="low">Low &lt;30%</SelectItem>
              <SelectItem value="medium">Medium 30-70%</SelectItem>
              <SelectItem value="high">High &gt;70%</SelectItem>
            </SelectContent>
          </Select>
          <Select value={sortDraft} onValueChange={(value) => setSortDraft(value as SiteSortOption)}>
            <SelectTrigger aria-label="Sort by">
              <SelectValue placeholder="Sort" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="created">Newest</SelectItem>
              <SelectItem value="activity_asc">Least active</SelectItem>
              <SelectItem value="activity_desc">Most active</SelectItem>
            </SelectContent>
          </Select>
          <LoadingButton
            type="submit"
            variant="default"
            loading={isNavigating}
            loadingText="Applying..."
          >
            Apply
          </LoadingButton>
          <LoadingButton
            type="button"
            variant="outline"
            loading={isNavigating}
            loadingText="Resetting..."
            onClick={() => navigateTo(clearFiltersHref, "Resetting filters...")}
          >
            Reset
          </LoadingButton>
        </form>
        <p className="sr-only" aria-live="polite">
          {isNavigating ? navigationLabel : ""}
        </p>

        {isNavigating ? (
          <SectionLoadingSkeleton lines={7} className="mt-2" />
        ) : sortedRows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No memorial sites yet.</p>
        ) : (
          <div className="overflow-x-auto" aria-busy={isNavigating}>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="w-8 py-2 pr-1 font-medium" />
                  <th className="py-2 pr-4 font-medium">Memorial</th>
                  <th className="py-2 pr-4 font-medium">Subdomain</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 pr-4 font-medium">Health</th>
                </tr>
              </thead>
              <tbody>
                {sortedRows.map((row) => {
                  const created = new Date(row.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
                  const lastModified = new Date(row.lastModifiedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
                  const status = statusOf(row)
                  const isExpanded = expandedId === row.id
                  return (
                    <Fragment key={row.id}>
                    <tr
                      className="border-b border-border/60 last:border-b-0 cursor-pointer hover:bg-muted/40 transition-colors"
                      onClick={() => setExpandedId(isExpanded ? null : row.id)}
                    >
                      <td className="py-3 pr-1 text-muted-foreground">
                        {isExpanded
                          ? <ChevronDown className="h-4 w-4" />
                          : <ChevronRight className="h-4 w-4" />}
                      </td>
                      <td className="py-3 pr-4 font-medium text-foreground">
                        {row.memorialName}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-muted-foreground">
                        {row.slug}.OurEchoes.org
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        <div className="flex flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge status={status} />
                            {row.disputeHoldAt ? (
                              <Badge
                                variant="outline"
                                className="border-indigo-500/60 text-indigo-700 dark:text-indigo-300"
                                title={row.disputeHoldReason ?? undefined}
                              >
                                <Lock className="mr-1 h-3 w-3" />
                                Dispute hold
                              </Badge>
                            ) : null}
                          </div>
                          {row.disputeHoldAt && row.disputeHoldReason ? (
                            <span className="text-muted-foreground text-[11px]">
                              {row.disputeHoldReason}
                            </span>
                          ) : null}
                          {status === "suspended" && row.suspensionReason ? (
                            <span className="text-muted-foreground text-[11px]">
                              {row.suspensionReason}
                            </span>
                          ) : null}
                          {status === "pending-deletion" && row.scheduledPurgeAt ? (
                            <span className="text-muted-foreground text-[11px]">
                              purge {new Date(row.scheduledPurgeAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        <HealthBadge score={row.completeness} steps={row.completenessSteps} />
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="border-b border-border/60">
                        <td colSpan={5} className="bg-muted/30 px-4 py-4">
                          <div className="flex flex-col gap-4">
                            <div className="grid gap-x-8 gap-y-2 sm:grid-cols-2 lg:grid-cols-3 text-sm">
                            <div>
                              <span className="text-xs font-medium text-muted-foreground">Last activity</span>
                              <p>{formatRelativeActivity(row.lastAdminActivityAt)}</p>
                            </div>
                            <div>
                              <span className="text-xs font-medium text-muted-foreground">Counts</span>
                              <p>{row.counts.media} media · {row.counts.messages} msgs · {row.counts.contributors} people</p>
                            </div>
                            <div>
                              <span className="text-xs font-medium text-muted-foreground">Created</span>
                              <p>{created}</p>
                            </div>
                            <div>
                              <span className="text-xs font-medium text-muted-foreground">Last modified</span>
                              <p>{lastModified}</p>
                            </div>
                            {row.reminderSentAt && (
                              <div>
                                <span className="text-xs font-medium text-muted-foreground">Reminder sent</span>
                                <p>{new Date(row.reminderSentAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</p>
                              </div>
                            )}
                            <div className="sm:col-span-2 lg:col-span-3">
                              <span className="text-xs font-medium text-muted-foreground">Setup completeness</span>
                              <ul className="mt-1 space-y-1">
                                {row.completenessSteps.map((s) => (
                                  <li key={s.label} className="flex items-start gap-2 text-xs leading-snug">
                                    <span className="mt-px shrink-0 w-3 text-center">{s.done ? "✓" : "○"}</span>
                                    <span className={s.done ? "" : "opacity-50"}>
                                      {s.label} ({s.weight}%)
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                            </div>

                            <div className="flex flex-col gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                              <div className="flex flex-wrap gap-2">
                                <Button variant="outline" size="sm" asChild>
                                  <a href={`/?site=${row.slug}`} target="_blank" rel="noopener noreferrer">
                                    <ArrowUpRight className="mr-1.5 h-3.5 w-3.5" />
                                    View site
                                  </a>
                                </Button>
                                <Button variant="outline" size="sm" asChild>
                                  <a href={row.adminUrl} target="_blank" rel="noopener noreferrer">
                                    <ArrowUpRight className="mr-1.5 h-3.5 w-3.5" />
                                    Admin site
                                  </a>
                                </Button>
                                <Button variant="outline" size="sm" asChild>
                                  <Link href={`/platform-admin/sites/${row.id}`}>
                                    <Users className="mr-1.5 h-3.5 w-3.5" />
                                    Manage members
                                  </Link>
                                </Button>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={async () => {
                                      setReminder({ open: true, row, loading: true, sending: false, preview: null, editedBody: "" })
                                      const result = await previewSetupReminderAction({ siteId: row.id })
                                      if (!result.ok) {
                                        toast.error(result.error)
                                        setReminder((s) => ({ ...s, open: false, loading: false }))
                                        return
                                      }
                                      setReminder((s) => ({ ...s, loading: false, preview: result, editedBody: result.textBody }))
                                    }}
                                  >
                                    <Mail className="mr-1.5 h-3.5 w-3.5" />
                                    {row.reminderSentAt ? "Resend reminder" : "Send reminder"}
                                  </Button>
                                {status === "suspended" && (
                                  <Button variant="outline" size="sm" onClick={() => setConfirm({ open: true, row, kind: "reinstate" })}>
                                    <Play className="mr-1.5 h-3.5 w-3.5" />
                                    Reinstate
                                  </Button>
                                )}
                                {status === "active" && (
                                  <Button variant="outline" size="sm" onClick={() => setSuspend({ open: true, row, reason: "" })}>
                                    <Pause className="mr-1.5 h-3.5 w-3.5" />
                                    Suspend
                                  </Button>
                                )}
                                {status === "pending-deletion" && (
                                  <Button variant="outline" size="sm" onClick={() => setConfirm({ open: true, row, kind: "cancel-delete" })}>
                                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                                    Cancel deletion
                                  </Button>
                                )}
                                {status !== "pending-deletion" ? (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                      setDisputeHold({
                                        open: true,
                                        mode: row.disputeHoldAt ? "release" : "place",
                                        row,
                                        reason: row.disputeHoldReason ?? "",
                                      })
                                    }
                                  >
                                    {row.disputeHoldAt ? (
                                      <>
                                        <Unlock className="mr-1.5 h-3.5 w-3.5" />
                                        Release dispute hold
                                      </>
                                    ) : (
                                      <>
                                        <Lock className="mr-1.5 h-3.5 w-3.5" />
                                        Freeze edits (Dispute hold)
                                      </>
                                    )}
                                  </Button>
                                ) : null}
                              </div>
                              <div className="flex flex-wrap gap-2 border-t border-border/60 pt-2">
                                {status !== "pending-deletion" ? (
                                  <Button
                                    variant="destructive"
                                    size="sm"
                                    onClick={() => setDel({ open: true, row, step: 1, slug: "", graceDays: 7 })}
                                  >
                                    <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                                    Soft delete
                                  </Button>
                                ) : (
                                  <Button
                                    variant="destructive"
                                    size="sm"
                                    onClick={() => setPurge({ open: true, row, slug: "" })}
                                  >
                                    <ShieldAlert className="mr-1.5 h-3.5 w-3.5" />
                                    Purge now
                                  </Button>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {(page > 1 || hasMore) ? (
          <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
            <span>Page {page}</span>
            <div className="flex gap-2">
              {page > 1 ? (
                <LoadingButton
                  type="button"
                  size="sm"
                  variant="outline"
                  loading={isNavigating}
                  loadingText="Loading..."
                  onClick={() =>
                    navigateTo(
                      buildSitesHref({ query, status, health, sort, page }, { page: page - 1 }),
                      "Loading previous page...",
                    )
                  }
                >
                  Previous
                </LoadingButton>
              ) : null}
              {hasMore ? (
                <LoadingButton
                  type="button"
                  size="sm"
                  variant="outline"
                  loading={isNavigating}
                  loadingText="Loading..."
                  onClick={() =>
                    navigateTo(
                      buildSitesHref({ query, status, health, sort, page }, { page: page + 1 }),
                      "Loading next page...",
                    )
                  }
                >
                  Next
                </LoadingButton>
              ) : null}
            </div>
          </div>
        ) : null}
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
            <LoadingButton onClick={submitSuspend} loading={isPending} loadingText="Suspending...">
              Suspend
            </LoadingButton>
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
            <LoadingButton
              onClick={submitConfirm}
              loading={isPending}
              loadingText={confirm.kind === "reinstate" ? "Reinstating..." : "Cancelling..."}
            >
              {confirm.kind === "reinstate" ? "Reinstate" : "Cancel deletion"}
            </LoadingButton>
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
              <LoadingButton
                variant="destructive"
                onClick={submitDelete}
                disabled={del.slug !== del.row?.slug}
                loading={isPending}
                loadingText="Scheduling..."
              >
                Soft delete
              </LoadingButton>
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
            <LoadingButton
              variant="destructive"
              onClick={submitPurge}
              disabled={purge.slug !== purge.row?.slug}
              loading={isPending}
              loadingText="Purging..."
            >
              Purge forever
            </LoadingButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Setup reminder preview dialog */}
      <Dialog
        open={disputeHold.open}
        onOpenChange={(open) =>
          open ? null : setDisputeHold({ open: false, mode: "place", row: null, reason: "" })
        }
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {disputeHold.mode === "place" ? (
                <>
                  <Lock className="h-4 w-4" /> Freeze edits (Dispute hold)
                </>
              ) : (
                <>
                  <Unlock className="h-4 w-4" /> Release dispute hold
                </>
              )}
            </DialogTitle>
            <DialogDescription>
              {disputeHold.row ? (
                disputeHold.mode === "place" ? (
                  <>
                    Keeps approved memories on <span className="font-mono">{disputeHold.row.slug}</span> online while
                    freezing Memorial Admin member changes, unpublishing, deletion, and privacy edits during
                    next-of-kin verification.
                  </>
                ) : (
                  <>
                    Restores Memorial Admin editing and stewardship controls for{" "}
                    <span className="font-mono">{disputeHold.row.slug}</span>.
                  </>
                )
              ) : null}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="dispute-hold-reason">
              {disputeHold.mode === "place" ? "Reason (required)" : "Resolution note (optional)"}
            </Label>
            <Textarea
              id="dispute-hold-reason"
              value={disputeHold.reason}
              onChange={(e) => setDisputeHold((s) => ({ ...s, reason: e.target.value }))}
              placeholder={
                disputeHold.mode === "place"
                  ? "Recorded in audit logs; e.g. next-of-kin dispute under review."
                  : "Optional note recorded in audit logs."
              }
              rows={3}
              autoFocus
            />
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost">Cancel</Button>
            </DialogClose>
            <LoadingButton
              onClick={submitDisputeHold}
              loading={isPending}
              loadingText={disputeHold.mode === "place" ? "Freezing..." : "Releasing..."}
            >
              {disputeHold.mode === "place" ? "Freeze edits" : "Release hold"}
            </LoadingButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={reminder.open}
        onOpenChange={(open) => {
          if (!open) setReminder({ open: false, row: null, loading: false, sending: false, preview: null, editedBody: "" })
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mail className="h-4 w-4" /> Setup reminder email
            </DialogTitle>
            <DialogDescription>
              Preview and optionally edit the email before sending.
            </DialogDescription>
          </DialogHeader>
          {reminder.loading ? (
            <div className="flex items-center justify-center py-8">
              <SectionLoadingSkeleton lines={5} />
            </div>
          ) : reminder.preview ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">To</Label>
                <Input value={reminder.preview.recipientEmail} readOnly className="bg-muted" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Subject</Label>
                <Input value={reminder.preview.subject} readOnly className="bg-muted" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reminder-body" className="text-xs text-muted-foreground">Body (editable)</Label>
                <Textarea
                  id="reminder-body"
                  value={reminder.editedBody}
                  onChange={(e) => setReminder((s) => ({ ...s, editedBody: e.target.value }))}
                  rows={12}
                  className="text-sm leading-relaxed"
                />
              </div>
            </div>
          ) : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost">Cancel</Button>
            </DialogClose>
            <LoadingButton
              disabled={reminder.loading || !reminder.preview}
              loading={reminder.sending}
              loadingText="Sending..."
              onClick={async () => {
                if (!reminder.row || !reminder.preview) return
                setReminder((s) => ({ ...s, sending: true }))
                const customBody = reminder.editedBody !== reminder.preview.textBody
                  ? reminder.editedBody
                  : undefined
                const result = await sendSetupReminderAction({
                  siteId: reminder.row.id,
                  customTextBody: customBody,
                })
                if (!result.ok) {
                  toast.error(result.error)
                  setReminder((s) => ({ ...s, sending: false }))
                  return
                }
                toast.success(`Setup reminder sent for ${reminder.row.slug}`)
                setReminder({ open: false, row: null, loading: false, sending: false, preview: null, editedBody: "" })
              }}
            >
              Send email
            </LoadingButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
