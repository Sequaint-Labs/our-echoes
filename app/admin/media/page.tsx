"use client"

import { ModerationQueue } from "@/components/admin/moderation-queue"

export default function AdminMediaQueuePage() {
  return (
    <ModerationQueue
      layout="single-section"
      defaultTab="media"
      title="Media Queue"
      description="Approve new uploads or unpublish live items without deleting them"
    />
  )
}
