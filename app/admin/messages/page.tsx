"use client"

import { ModerationQueue } from "@/components/admin/moderation-queue"

export default function AdminMessagesQueuePage() {
  return (
    <ModerationQueue
      layout="single-section"
      defaultTab="messages"
      title="Messages Queue"
      description="Approve new tributes or unpublish live ones without deleting them"
    />
  )
}
