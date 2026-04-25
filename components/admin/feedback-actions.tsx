"use client"

import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { MoreHorizontal, Eye, CheckCircle, Trash2 } from "lucide-react"
import { toast } from "sonner"

interface FeedbackActionsProps {
  feedbackId: string
  currentStatus: "new" | "reviewed" | "resolved"
}

export function FeedbackActions({ feedbackId, currentStatus }: FeedbackActionsProps) {
  const router = useRouter()
  const supabase = createClient()

  const updateStatus = async (status: "new" | "reviewed" | "resolved") => {
    const { error } = await supabase
      .from("feedback")
      .update({ status })
      .eq("id", feedbackId)

    if (error) {
      toast.error("Failed to update status")
      return
    }

    toast.success(`Marked as ${status}`)
    router.refresh()
  }

  const deleteFeedback = async () => {
    if (!confirm("Are you sure you want to delete this feedback?")) return

    const { error } = await supabase
      .from("feedback")
      .delete()
      .eq("id", feedbackId)

    if (error) {
      toast.error("Failed to delete feedback")
      return
    }

    toast.success("Feedback deleted")
    router.refresh()
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-8 w-8">
          <MoreHorizontal className="h-4 w-4" />
          <span className="sr-only">Actions</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {currentStatus !== "reviewed" && (
          <DropdownMenuItem onClick={() => updateStatus("reviewed")}>
            <Eye className="h-4 w-4 mr-2" />
            Mark as Reviewed
          </DropdownMenuItem>
        )}
        {currentStatus !== "resolved" && (
          <DropdownMenuItem onClick={() => updateStatus("resolved")}>
            <CheckCircle className="h-4 w-4 mr-2" />
            Mark as Resolved
          </DropdownMenuItem>
        )}
        {currentStatus !== "new" && (
          <DropdownMenuItem onClick={() => updateStatus("new")}>
            Mark as New
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={deleteFeedback} className="text-destructive">
          <Trash2 className="h-4 w-4 mr-2" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
