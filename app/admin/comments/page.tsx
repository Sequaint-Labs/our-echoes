"use client"

import { ModerationQueue } from "@/components/admin/moderation-queue"

export default function AdminCommentsQueuePage() {
  return (
    <ModerationQueue
      defaultTab="comments"
      title="Comments Queue"
      description="Approve new comments or unpublish live ones without deleting them"
    />
  )
}
