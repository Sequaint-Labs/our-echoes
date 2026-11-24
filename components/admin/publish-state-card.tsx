"use client"

import { useState, useTransition } from "react"
import { Share2 } from "lucide-react"
import { toast } from "sonner"
import { setMemorialPublishState } from "@/app/admin/site-setup/publish-state-actions"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ShareServiceKitModal } from "@/components/admin/share-service-kit-modal"

type PublishStateCardProps = {
  siteId: string
  siteSlug: string
  memorialName?: string
  initialPublished: boolean
}

export function PublishStateCard({
  siteId,
  siteSlug,
  memorialName,
  initialPublished,
}: PublishStateCardProps) {
  const [published, setPublished] = useState(initialPublished)
  const [kitOpen, setKitOpen] = useState(false)
  const [justPublished, setJustPublished] = useState(false)
  const [isPending, startTransition] = useTransition()

  const desiredState = published ? "unpublished" : "published"
  const displayName = memorialName?.trim() || siteSlug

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
      const nextPublished = result.newState === "published"
      setPublished(nextPublished)
      if (nextPublished) {
        setJustPublished(true)
        setKitOpen(true)
        toast.success("Memorial is now live and visible to visitors.")
      } else {
        setJustPublished(false)
        toast.success("Memorial moved back to draft. Only admins can see it.")
      }
    })
  }

  return (
    <>
      <Card id="publish-status">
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
          <div className="flex flex-wrap items-center gap-2">
            {published ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setJustPublished(false)
                  setKitOpen(true)
                }}
              >
                <Share2 className="mr-1.5 h-4 w-4" />
                Share &amp; Service Kit
              </Button>
            ) : null}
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
          </div>
        </CardContent>
      </Card>

      <ShareServiceKitModal
        open={kitOpen}
        onOpenChange={setKitOpen}
        siteId={siteId}
        siteSlug={siteSlug}
        memorialName={displayName}
        justPublished={justPublished}
      />
    </>
  )
}
