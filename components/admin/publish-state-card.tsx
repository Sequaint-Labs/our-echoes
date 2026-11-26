"use client"

import { useState, useTransition } from "react"
import { Mail, CheckCircle2, Share2 } from "lucide-react"
import { toast } from "sonner"
import { setMemorialPublishState } from "@/app/admin/site-setup/publish-state-actions"
import { createClient } from "@/lib/supabase/client"
import { getAuthSiteOrigin, getEmailAuthCallbackUrl } from "@/lib/site-url"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ShareServiceKitModal } from "@/components/admin/share-service-kit-modal"

const POST_AUTH_REDIRECT_COOKIE = "ourechoes_post_auth_next"

type PublishStateCardProps = {
  siteId: string
  siteSlug: string
  memorialName?: string
  initialPublished: boolean
  userEmail?: string | null
}

export function PublishStateCard({
  siteId,
  siteSlug,
  memorialName,
  initialPublished,
  userEmail,
}: PublishStateCardProps) {
  const [published, setPublished] = useState(initialPublished)
  const [kitOpen, setKitOpen] = useState(false)
  const [justPublished, setJustPublished] = useState(false)
  const [needsEmailVerification, setNeedsEmailVerification] = useState(false)
  const [verificationSent, setVerificationSent] = useState(false)
  const [sendingVerification, setSendingVerification] = useState(false)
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
        if (result.code === "email_unverified") {
          setNeedsEmailVerification(true)
          setVerificationSent(false)
        }
        toast.error(result.error)
        return
      }
      setNeedsEmailVerification(false)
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

  async function handleSendVerificationLink() {
    setSendingVerification(true)
    try {
      const supabase = createClient()
      let targetEmail = userEmail?.trim() || ""
      if (!targetEmail) {
        const { data } = await supabase.auth.getUser()
        targetEmail = data.user?.email?.trim() || ""
      }
      if (!targetEmail) {
        toast.error("Could not determine your account email. Please sign in again.")
        return
      }

      if (typeof document !== "undefined") {
        const nextPath = `/admin/site-setup${siteSlug ? `?site=${encodeURIComponent(siteSlug)}` : ""}`
        document.cookie = `${POST_AUTH_REDIRECT_COOKIE}=${encodeURIComponent(nextPath)}; Path=/; Max-Age=900; SameSite=Lax`
      }

      const emailRedirectTo = getEmailAuthCallbackUrl(getAuthSiteOrigin(), "/")
      const { error } = await supabase.auth.signInWithOtp({
        email: targetEmail,
        options: {
          shouldCreateUser: false,
          emailRedirectTo,
        },
      })
      if (error) {
        toast.error(error.message)
        return
      }
      setVerificationSent(true)
      toast.success(`Verification link sent to ${targetEmail}.`)
    } finally {
      setSendingVerification(false)
    }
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
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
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
          </div>

          {needsEmailVerification && !published ? (
            <div className="rounded-md border border-amber-300 bg-amber-50/80 p-3 text-sm text-amber-950">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p>
                  {verificationSent
                    ? "Check your inbox and click the verification link, then return here to publish."
                    : "Verify your email address once before publishing this memorial publicly."}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleSendVerificationLink}
                  disabled={sendingVerification || verificationSent}
                  className="shrink-0 bg-white"
                >
                  {verificationSent ? (
                    <>
                      <CheckCircle2 className="mr-1.5 h-4 w-4 text-emerald-600" />
                      Link sent
                    </>
                  ) : (
                    <>
                      <Mail className="mr-1.5 h-4 w-4" />
                      {sendingVerification ? "Sending…" : "Send verification link"}
                    </>
                  )}
                </Button>
              </div>
            </div>
          ) : null}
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
