"use client"

import { useState } from "react"
import { usePathname } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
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
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { toast } from "sonner"
import { MessageSquarePlus } from "lucide-react"
import { trackPostHogEvent } from "@/lib/analytics/posthog-events"
import {
  buildFeedbackOpenedEventProperties,
  buildFeedbackSubmittedEventProperties,
  FEEDBACK_OPENED_EVENT,
  FEEDBACK_SUBMITTED_EVENT,
} from "@/lib/analytics/feedback-events.mjs"
import { submitFeedbackOrReportAction } from "@/app/actions/reports"

interface FeedbackDialogProps {
  trigger?: React.ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
}

export function FeedbackDialog({ trigger, open: controlledOpen, onOpenChange }: FeedbackDialogProps) {
  const pathname = usePathname()
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false)
  const isControlled = controlledOpen !== undefined
  const open = isControlled ? controlledOpen : uncontrolledOpen
  const [type, setType] = useState<"bug" | "suggestion" | "other">("suggestion")
  const [message, setMessage] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const supabase = createClient()

  const getAnalyticsContext = () => {
    if (typeof window === "undefined") {
      return {
        pathname: pathname || "/",
        search: "",
        siteSlug: null as string | null,
        siteId: null as string | null,
      }
    }

    const params = new URLSearchParams(window.location.search)
    const querySiteSlug = params.get("site")
    const bodySiteSlug = document.body.dataset.siteSlug || null
    const bodySiteId = document.body.dataset.siteId || null

    return {
      pathname: window.location.pathname || pathname || "/",
      search: window.location.search,
      siteSlug: querySiteSlug || bodySiteSlug,
      siteId: bodySiteId,
    }
  }

  const handleSubmit = async () => {
    if (!message.trim()) {
      toast.error("Please enter a message")
      return
    }

    setIsSubmitting(true)

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      const analyticsContext = getAnalyticsContext()
      const pageUrl = typeof window !== "undefined" ? window.location.href : null

      const reportResult = await submitFeedbackOrReportAction({
        kind: "feedback",
        category: type,
        message: message.trim(),
        reporterEmail: user?.email ?? null,
        siteId: analyticsContext.siteId,
        siteSlug: analyticsContext.siteSlug,
        pageUrl,
      })

      if (!reportResult.ok) {
        toast.error(reportResult.error)
        return
      }

      try {
        trackPostHogEvent(
          FEEDBACK_SUBMITTED_EVENT,
          buildFeedbackSubmittedEventProperties({
            pathname: analyticsContext.pathname,
            search: analyticsContext.search,
            siteSlug: analyticsContext.siteSlug,
            context: "feedback_dialog",
            feedbackType: type,
            isAuthenticated: Boolean(user?.id),
            message: message.trim(),
            userId: user?.id ?? null,
            userEmail: user?.email ?? null,
            pageUrl,
            userAgent: typeof navigator !== "undefined" ? navigator.userAgent : null,
          }),
          analyticsContext.siteSlug ? { site_slug: analyticsContext.siteSlug } : undefined,
        )
      } catch (analyticsError) {
        console.warn("Failed to capture feedback_submitted analytics event", analyticsError)
      }

      toast.success("Thank you for your feedback!")
      setMessage("")
      setType("suggestion")
      if (!isControlled) setUncontrolledOpen(false)
      onOpenChange?.(false)
    } catch (error) {
      console.error("Error submitting feedback:", error)
      toast.error("Failed to submit feedback. Please try again.")
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleOpenChange = (newOpen: boolean) => {
    if (newOpen) {
      const analyticsContext = getAnalyticsContext()
      try {
        trackPostHogEvent(
          FEEDBACK_OPENED_EVENT,
          buildFeedbackOpenedEventProperties({
            pathname: analyticsContext.pathname,
            search: analyticsContext.search,
            siteSlug: analyticsContext.siteSlug,
            context: "feedback_dialog",
          }),
          analyticsContext.siteSlug ? { site_slug: analyticsContext.siteSlug } : undefined,
        )
      } catch (analyticsError) {
        console.warn("Failed to capture feedback_opened analytics event", analyticsError)
      }
    }

    if (!isControlled) setUncontrolledOpen(newOpen)
    onOpenChange?.(newOpen)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {(!isControlled || trigger) && (
        <DialogTrigger asChild>
          {trigger || (
            <Button variant="outline" size="sm">
              <MessageSquarePlus className="h-4 w-4 mr-2" />
              Feedback
            </Button>
          )}
        </DialogTrigger>
      )}
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Send Feedback</DialogTitle>
          <DialogDescription>
            Found a bug or have a suggestion? Let us know and we&apos;ll look into it.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="feedback-type">Type</Label>
            <Select value={type} onValueChange={(v) => setType(v as typeof type)}>
              <SelectTrigger id="feedback-type">
                <SelectValue placeholder="Select type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="bug">Bug Report</SelectItem>
                <SelectItem value="suggestion">Suggestion</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="feedback-message">Message</Label>
            <Textarea
              id="feedback-message"
              placeholder={
                type === "bug"
                  ? "Please describe the issue you encountered..."
                  : type === "suggestion"
                  ? "Share your idea or suggestion..."
                  : "What would you like to tell us?"
              }
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={5}
              className="resize-none"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={isSubmitting || !message.trim()}>
            {isSubmitting ? "Sending..." : "Send Feedback"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
