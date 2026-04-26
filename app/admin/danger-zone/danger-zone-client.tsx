"use client"

import { useEffect, useState, useTransition } from "react"
import { AlertTriangle, Download, RotateCcw, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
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

import { cancelSiteDeletion, exportSiteData, requestSiteDeletion } from "./actions"

export type SiteSummary = {
  id: string
  slug: string
  name: string | null
  deletedAt: string | null
  scheduledPurgeAt: string | null
}

type DeleteState = {
  open: boolean
  step: 1 | 2 | 3
  slug: string
  iAmTheOwner: boolean
  understandPermanent: boolean
  exportedIfNeeded: boolean
}

const initialDeleteState: DeleteState = {
  open: false,
  step: 1,
  slug: "",
  iAmTheOwner: false,
  understandPermanent: false,
  exportedIfNeeded: false,
}

function formatRemaining(ms: number): string {
  if (ms <= 0) return "due any moment"
  const days = Math.floor(ms / (24 * 60 * 60 * 1000))
  const hours = Math.floor((ms % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000))
  const minutes = Math.floor((ms % (60 * 60 * 1000)) / (60 * 1000))
  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${minutes}m`
  return `${minutes}m`
}

export function DangerZoneClient({
  site,
  canDelete,
  counts,
}: {
  site: SiteSummary
  canDelete: boolean
  counts: { media: number; messages: number; members: number }
}) {
  const [exportLink, setExportLink] = useState<{ url: string; expiresAt: string; sizeBytes: number } | null>(
    null,
  )
  const [deleteDialog, setDeleteDialog] = useState<DeleteState>(initialDeleteState)
  const [isPending, startTransition] = useTransition()
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!site.scheduledPurgeAt) return
    const id = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(id)
  }, [site.scheduledPurgeAt])

  const remainingMs = site.scheduledPurgeAt
    ? new Date(site.scheduledPurgeAt).getTime() - now
    : null

  const startExport = () => {
    startTransition(async () => {
      const result = await exportSiteData({ siteId: site.id })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      setExportLink({
        url: result.downloadUrl,
        expiresAt: result.expiresAt,
        sizeBytes: result.sizeBytes,
      })
      toast.success("Export ready. Link expires in 1 hour.")
    })
  }

  const submitDelete = () => {
    if (deleteDialog.slug !== site.slug) {
      toast.error("Slug confirmation does not match.")
      return
    }
    startTransition(async () => {
      const result = await requestSiteDeletion({
        siteId: site.id,
        slugConfirmation: deleteDialog.slug,
        attestations: {
          iAmTheOwner: deleteDialog.iAmTheOwner,
          understandPermanent: deleteDialog.understandPermanent,
          exportedIfNeeded: deleteDialog.exportedIfNeeded,
        },
      })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success("Memorial scheduled for deletion. You can cancel during the grace period.")
      setDeleteDialog(initialDeleteState)
    })
  }

  const submitCancel = () => {
    startTransition(async () => {
      const result = await cancelSiteDeletion({ siteId: site.id })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success("Deletion canceled. Memorial restored.")
    })
  }

  const allAttestationsChecked =
    deleteDialog.iAmTheOwner && deleteDialog.understandPermanent && deleteDialog.exportedIfNeeded

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Download className="h-5 w-5" />
            Export all site data
          </CardTitle>
          <CardDescription>
            Download a zip with a manifest, NDJSON snapshots of every table, and every uploaded media file.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button onClick={startExport} disabled={isPending}>
            {isPending ? "Building export..." : "Generate export"}
          </Button>
          {exportLink ? (
            <div className="rounded-md border bg-muted/40 p-3 text-sm">
              <p className="mb-2 font-medium">Export ready</p>
              <p className="text-xs text-muted-foreground">
                {(exportLink.sizeBytes / (1024 * 1024)).toFixed(2)} MB · expires{" "}
                {new Date(exportLink.expiresAt).toLocaleString()}
              </p>
              <Button asChild variant="outline" size="sm" className="mt-2">
                <a href={exportLink.url} download>
                  Download zip
                </a>
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {canDelete ? (
        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg text-destructive">
              <Trash2 className="h-5 w-5" />
              Delete this memorial
            </CardTitle>
            <CardDescription>
              Permanent removal of {counts.media} media, {counts.messages} messages, and {counts.members}{" "}
              member records. 7-day grace period; you can cancel any time before the timer runs out.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {site.deletedAt ? (
              <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
                <div className="flex items-center gap-2 text-destructive">
                  <AlertTriangle className="h-4 w-4" />
                  <span className="font-medium">
                    Pending deletion
                    {remainingMs !== null ? ` · ${formatRemaining(remainingMs)} left` : ""}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Scheduled purge:{" "}
                  {site.scheduledPurgeAt
                    ? new Date(site.scheduledPurgeAt).toLocaleString()
                    : "unknown"}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  onClick={submitCancel}
                  disabled={isPending}
                >
                  <RotateCcw className="mr-1 h-3 w-3" />
                  Cancel deletion
                </Button>
              </div>
            ) : (
              <Button
                variant="destructive"
                onClick={() => setDeleteDialog({ ...initialDeleteState, open: true })}
              >
                <Trash2 className="mr-1 h-4 w-4" /> Delete this memorial...
              </Button>
            )}
          </CardContent>
        </Card>
      ) : null}

      <Dialog
        open={deleteDialog.open}
        onOpenChange={(open) => (open ? null : setDeleteDialog(initialDeleteState))}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              Delete {site.name ?? site.slug}
            </DialogTitle>
            <DialogDescription>
              Step {deleteDialog.step} of 3. The memorial is hidden immediately and permanently removed
              after the 7-day grace period.
            </DialogDescription>
          </DialogHeader>

          {deleteDialog.step === 1 ? (
            <div className="space-y-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
              <p className="font-medium">This is permanent.</p>
              <ul className="list-disc pl-4 text-xs">
                <li>Visitors can no longer reach the memorial.</li>
                <li>Members lose access (you can re-invite them only by recreating the memorial).</li>
                <li>All media files are deleted from storage when the timer ends.</li>
              </ul>
            </div>
          ) : null}

          {deleteDialog.step === 2 ? (
            <div className="space-y-3">
              <label className="flex items-start gap-2 text-sm">
                <Checkbox
                  checked={deleteDialog.iAmTheOwner}
                  onCheckedChange={(v) =>
                    setDeleteDialog((s) => ({ ...s, iAmTheOwner: v === true }))
                  }
                />
                <span>I am the Memorial Owner of this site.</span>
              </label>
              <label className="flex items-start gap-2 text-sm">
                <Checkbox
                  checked={deleteDialog.understandPermanent}
                  onCheckedChange={(v) =>
                    setDeleteDialog((s) => ({ ...s, understandPermanent: v === true }))
                  }
                />
                <span>I understand the data cannot be recovered after the grace period.</span>
              </label>
              <label className="flex items-start gap-2 text-sm">
                <Checkbox
                  checked={deleteDialog.exportedIfNeeded}
                  onCheckedChange={(v) =>
                    setDeleteDialog((s) => ({ ...s, exportedIfNeeded: v === true }))
                  }
                />
                <span>I have exported anything I want to keep (or I do not need a copy).</span>
              </label>
            </div>
          ) : null}

          {deleteDialog.step === 3 ? (
            <div className="space-y-1.5">
              <Label htmlFor="confirm-slug">
                Type <span className="font-mono">{site.slug}</span> to confirm
              </Label>
              <Input
                id="confirm-slug"
                value={deleteDialog.slug}
                onChange={(e) => setDeleteDialog((s) => ({ ...s, slug: e.target.value }))}
                placeholder={site.slug}
                autoFocus
              />
            </div>
          ) : null}

          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost">Cancel</Button>
            </DialogClose>
            {deleteDialog.step < 3 ? (
              <Button
                variant="destructive"
                disabled={deleteDialog.step === 2 && !allAttestationsChecked}
                onClick={() =>
                  setDeleteDialog((s) => ({ ...s, step: (s.step + 1) as 1 | 2 | 3 }))
                }
              >
                Continue
              </Button>
            ) : (
              <Button
                variant="destructive"
                disabled={isPending || deleteDialog.slug !== site.slug || !allAttestationsChecked}
                onClick={submitDelete}
              >
                {isPending ? "Scheduling..." : "Delete memorial"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
