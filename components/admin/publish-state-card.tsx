"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"
import { setMemorialPublishState } from "@/app/admin/site-setup/publish-state-actions"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

type PublishStateCardProps = {
  siteId: string
  siteSlug: string
  initialPublished: boolean
}

export function PublishStateCard({ siteId, siteSlug, initialPublished }: PublishStateCardProps) {
  const [published, setPublished] = useState(initialPublished)
  const [isPending, startTransition] = useTransition()

  const desiredState = published ? "unpublished" : "published"

  function handleToggle() {
    startTransition(async () => {
      const result = await setMemorialPublishState({
        siteId,
        siteSlug,
        desiredState,
      })
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      setPublished(result.newState === "published")
      toast.success(
        result.newState === "published"
          ? "Memorial is now live and visible to visitors."
          : "Memorial moved back to draft. Only admins can see it.",
      )
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Publish status</CardTitle>
        <CardDescription>
          Control whether the public can see this memorial. Drafts stay accessible to admins so
          you can finish setting up.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium">
            {published ? (
              <span className="text-emerald-600">Published</span>
            ) : (
              <span className="text-amber-600">Draft — only admins can see this</span>
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            {published
              ? "Visitors can view the memorial site."
              : "Visitors see a polite \"being prepared\" placeholder. Admins continue to see the full site."}
          </p>
        </div>
        <Button
          type="button"
          variant={published ? "outline" : "default"}
          onClick={handleToggle}
          disabled={isPending}
          aria-busy={isPending}
        >
          {isPending
            ? "Saving…"
            : published
              ? "Unpublish (move back to draft)"
              : "Publish memorial"}
        </Button>
      </CardContent>
    </Card>
  )
}
