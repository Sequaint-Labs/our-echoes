"use client"

import { useState, useTransition } from "react"
import { Flag } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { submitFeedbackOrReportAction } from "@/app/actions/reports"

export type ReportConcernCategory =
  | "living_person_or_fake"
  | "unauthorized_family_dispute"
  | "harassment_or_abuse"
  | "copyright_or_illegal"
  | "other"

export interface ReportConcernDialogProps {
  trigger?: React.ReactNode
  triggerLabel?: string
  triggerClassName?: string
  siteId?: string | null
  siteSlug?: string | null
  contentType?: string | null
  contentId?: string | null
  defaultCategory?: ReportConcernCategory
}

export function ReportConcernDialog({
  trigger,
  triggerLabel,
  triggerClassName,
  siteId,
  siteSlug,
  contentType,
  contentId,
  defaultCategory = "harassment_or_abuse",
}: ReportConcernDialogProps) {
  const [open, setOpen] = useState(false)
  const [category, setCategory] = useState<ReportConcernCategory>(defaultCategory)
  const [reporterEmail, setReporterEmail] = useState("")
  const [message, setMessage] = useState("")
  const [isPending, startTransition] = useTransition()

  const resolveClientSiteContext = () => {
    if (typeof window === "undefined") {
      return {
        resolvedSiteSlug: siteSlug ?? null,
        resolvedSiteId: siteId ?? null,
        pageUrl: null as string | null,
      }
    }
    const params = new URLSearchParams(window.location.search)
    const querySlug = params.get("site")
    const bodySlug = document.body.dataset.siteSlug || null
    const bodyId = document.body.dataset.siteId || null
    return {
      resolvedSiteSlug: siteSlug || querySlug || bodySlug || null,
      resolvedSiteId: siteId || bodyId || null,
      pageUrl: window.location.href,
    }
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!message.trim()) {
      toast.error("Please describe your concern so our Trust & Safety team can review.")
      return
    }

    const ctx = resolveClientSiteContext()
    startTransition(async () => {
      const result = await submitFeedbackOrReportAction({
        kind: "abuse_report",
        category,
        message: message.trim(),
        reporterEmail: reporterEmail.trim() || null,
        siteId: ctx.resolvedSiteId,
        siteSlug: ctx.resolvedSiteSlug,
        contentType: contentType ?? null,
        contentId: contentId ?? null,
        pageUrl: ctx.pageUrl,
      })

      if (!result.ok) {
        toast.error(result.error)
        return
      }

      toast.success("Thank you. Your report has been received by our Trust & Safety team.")
      setMessage("")
      setReporterEmail("")
      setOpen(false)
    })
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ? (
          trigger
        ) : triggerLabel ? (
          <button type="button" className={triggerClassName}>
            {triggerLabel}
          </button>
        ) : (
          <Button variant="outline" size="sm">
            <Flag className="mr-2 h-4 w-4" />
            Report a Concern
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Report a Concern</DialogTitle>
          <DialogDescription>
            Report safety, stewardship, or legal concerns confidentially to Sequaint Labs Trust &amp; Safety.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="report-category">Reason for report</Label>
            <Select
              value={category}
              onValueChange={(value) => setCategory(value as ReportConcernCategory)}
            >
              <SelectTrigger id="report-category">
                <SelectValue placeholder="Select a category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="living_person_or_fake">
                  Living-person or fake memorial
                </SelectItem>
                <SelectItem value="unauthorized_family_dispute">
                  Unauthorized family memorial / dispute
                </SelectItem>
                <SelectItem value="harassment_or_abuse">
                  Harassment or abusive content
                </SelectItem>
                <SelectItem value="copyright_or_illegal">
                  Copyright or illegal media
                </SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="report-email">Your email (optional, for EU DSA receipt &amp; updates)</Label>
            <Input
              id="report-email"
              type="email"
              placeholder="you@example.com"
              value={reporterEmail}
              onChange={(e) => setReporterEmail(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="report-message">Details</Label>
            <Textarea
              id="report-message"
              rows={5}
              placeholder="Please share links, context, or your relationship to the memorial so our team can act swiftly and respectfully..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="resize-none"
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending || !message.trim()}>
              {isPending ? "Submitting..." : "Submit Report"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
