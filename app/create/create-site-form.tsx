"use client"

import { useActionState, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Check, CheckCircle2, ExternalLink, ImagePlus, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import { EchoesSpinner } from "@/components/loading/echoes-spinner"
import { LoadingButton } from "@/components/loading/loading-button"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { PronounsField } from "@/components/forms/pronouns-field"
import { TurnstileWidget } from "@/components/security/turnstile-widget"
import { ImageCropDialog } from "@/components/admin/image-crop-dialog"
import { PENDING_CREATE_PORTRAIT_STORAGE_KEY } from "./pre-auth-intake"
import { suggestMemorialSlugs } from "@/lib/create-flow/slug-suggestions.mjs"
import { isHeicFile } from "@/lib/media/client-image-prep-core.mjs"
import { prepareImageForUpload } from "@/lib/media/client-image-prep"
import type { CreateMemorialIntakeDraft } from "@/lib/create-flow/intake-draft"
import { createClient } from "@/lib/supabase/client"
import { MEMORIAL_MEDIA_BUCKET } from "@/lib/supabase/storage"
import { saveMemorialBasics } from "@/app/admin/site-setup/memorial-basics-actions"
import {
  checkSlugAvailability,
  createMemorialSiteAction,
  type SlugAvailability,
} from "./actions"
import { INITIAL_CREATE_SITE_STATE } from "./create-site-state"
import { trackCta } from "@/lib/analytics/cta-tracking"

type SlugCheckState =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "result"; result: SlugAvailability }

type CreateSiteFormProps = {
  initialDraft?: CreateMemorialIntakeDraft
}

async function dataUrlToJpegBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl)
  return res.blob()
}

export function CreateSiteForm({ initialDraft }: CreateSiteFormProps) {
  const router = useRouter()
  const [state, formAction, isPending] = useActionState(
    createMemorialSiteAction,
    INITIAL_CREATE_SITE_STATE,
  )

  const personNameDefault = initialDraft?.personName ?? ""
  const knownAsDefault = initialDraft?.knownAs ?? ""

  const [personName, setPersonName] = useState(personNameDefault)
  const [deathDate, setDeathDate] = useState(initialDraft?.deathDate ?? "")
  const suggestedSlugs = useMemo(
    () => suggestMemorialSlugs(personName, deathDate),
    [personName, deathDate],
  )
  const [slug, setSlug] = useState(initialDraft?.siteSlug || suggestedSlugs[0] || "")
  const [slugTouched, setSlugTouched] = useState(Boolean(initialDraft?.siteSlug))
  const [slugCheck, setSlugCheck] = useState<SlugCheckState>({ kind: "idle" })
  const [stagedPortraitFile, setStagedPortraitFile] = useState<File | null>(null)
  const [stagedDataUrl, setStagedDataUrl] = useState<string | null>(null)
  const [pendingCropFile, setPendingCropFile] = useState<File | null>(null)
  const [cropDialogOpen, setCropDialogOpen] = useState(false)
  const [preparingPortrait, setPreparingPortrait] = useState(false)
  const [uploadingPortrait, setUploadingPortrait] = useState(false)
  const portraitInputRef = useRef<HTMLInputElement | null>(null)
  const portraitUploadedRef = useRef(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const requestIdRef = useRef(0)

  const portraitPreview = useMemo(() => {
    if (stagedPortraitFile) return URL.createObjectURL(stagedPortraitFile)
    return stagedDataUrl
  }, [stagedPortraitFile, stagedDataUrl])

  useEffect(() => {
    if (!stagedPortraitFile || !portraitPreview || !portraitPreview.startsWith("blob:")) return
    return () => URL.revokeObjectURL(portraitPreview)
  }, [stagedPortraitFile, portraitPreview])

  useEffect(() => {
    if (typeof window === "undefined") return
    try {
      const saved = window.sessionStorage.getItem(PENDING_CREATE_PORTRAIT_STORAGE_KEY)
      if (saved && saved.startsWith("data:image/")) {
        setStagedDataUrl(saved)
      }
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    if (slugTouched) return
    if (suggestedSlugs[0]) {
      setSlug(suggestedSlugs[0])
    }
  }, [suggestedSlugs, slugTouched])

  useEffect(() => {
    if (state.status !== "success" || !state.siteSlug) return
    trackCta("create_memorial", {
      site_slug: state.siteSlug,
      source: "create_form",
    })
  }, [state.status, state.siteSlug])

  useEffect(() => {
    if (
      state.status !== "success"
      || !state.siteId
      || !state.siteSlug
      || portraitUploadedRef.current
    ) {
      return
    }
    if (!stagedPortraitFile && !stagedDataUrl) return

    portraitUploadedRef.current = true
    const targetSiteId = state.siteId
    const targetSiteSlug = state.siteSlug

    ;(async () => {
      setUploadingPortrait(true)
      try {
        const supabase = createClient()
        const {
          data: { user: authedUser },
        } = await supabase.auth.getUser()
        if (!authedUser) return

        const blobToUpload: Blob = stagedPortraitFile
          ? stagedPortraitFile
          : await dataUrlToJpegBlob(stagedDataUrl!)

        const path = `${authedUser.id}/hero/${targetSiteId}-${Date.now()}.jpg`
        const { error: uploadErr } = await supabase.storage
          .from(MEMORIAL_MEDIA_BUCKET)
          .upload(path, blobToUpload, {
            contentType: blobToUpload.type || "image/jpeg",
            upsert: false,
          })
        if (uploadErr) {
          toast.error(`Memorial created, but portrait upload failed: ${uploadErr.message}`)
          return
        }

        const { data: pub } = supabase.storage.from(MEMORIAL_MEDIA_BUCKET).getPublicUrl(path)
        const saveRes = await saveMemorialBasics({
          siteId: targetSiteId,
          siteSlug: targetSiteSlug,
          heroImageUrl: pub.publicUrl,
        })
        if (!saveRes.ok) {
          toast.error(`Memorial created, but saving the portrait failed: ${saveRes.error}`)
          return
        }

        if (typeof window !== "undefined") {
          window.sessionStorage.removeItem(PENDING_CREATE_PORTRAIT_STORAGE_KEY)
        }
      } catch {
        toast.error("Memorial created, but portrait upload failed. You can upload it in Memorial Setup.")
      } finally {
        setUploadingPortrait(false)
      }
    })()
  }, [state.status, state.siteId, state.siteSlug, stagedPortraitFile, stagedDataUrl])

  function buildAdminUrl(targetSlug: string, adminPath: string): string {
    const cleanPath = adminPath.split("?")[0] || "/admin/site-setup"
    if (typeof window === "undefined") return cleanPath
    const host = window.location.host
    const isLocalhost = /(^|\.)localhost(:\d+)?$/i.test(host)
    if (isLocalhost) {
      const port = window.location.port || "3000"
      return `http://${targetSlug}.localhost:${port}${cleanPath}`
    }
    return `https://${targetSlug}.ourechoes.org${cleanPath}`
  }

  function handleContinueToSetup(targetSlug: string, adminPath: string) {
    const url = buildAdminUrl(targetSlug, adminPath)
    if (typeof window !== "undefined") {
      window.location.href = url
      return
    }
    router.push(adminPath)
  }

  const [turnstileToken, setTurnstileToken] = useState<string | null>(null)
  const [turnstileResetNonce, setTurnstileResetNonce] = useState(0)
  useEffect(() => {
    if (state.status === "error") {
      setTurnstileResetNonce((n) => n + 1)
      setTurnstileToken(null)
    }
  }, [state])

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    const trimmed = slug.trim().toLowerCase()
    if (!trimmed) {
      setSlugCheck({ kind: "idle" })
      return
    }
    setSlugCheck({ kind: "checking" })
    const requestId = ++requestIdRef.current
    debounceRef.current = setTimeout(async () => {
      const result = await checkSlugAvailability(trimmed)
      if (requestId !== requestIdRef.current) return
      setSlugCheck({ kind: "result", result })
    }, 350)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [slug])

  const slugStatusContent = useMemo(() => {
    if (slugCheck.kind === "idle") return null
    if (slugCheck.kind === "checking") {
      return (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <EchoesSpinner size="sm" />
          Checking availability...
        </p>
      )
    }
    const r = slugCheck.result
    if (r.status === "available") {
      return (
        <p className="flex items-center gap-1.5 text-xs text-green-700">
          <Check className="h-3 w-3" />
          {slug}.OurEchoes.org is available
        </p>
      )
    }
    if (r.status === "taken") {
      return (
        <p className="flex items-center gap-1.5 text-xs text-destructive">
          <X className="h-3 w-3" />
          {slug}.OurEchoes.org is already taken
        </p>
      )
    }
    return (
      <p className="flex items-center gap-1.5 text-xs text-destructive">
        <X className="h-3 w-3" />
        {r.message}
      </p>
    )
  }, [slugCheck, slug])

  if (state.status === "success" && state.siteSlug && state.adminPath) {
    const createdSlug = state.siteSlug
    const adminPath = state.adminPath
    const adminUrl = typeof window !== "undefined" ? buildAdminUrl(createdSlug, adminPath) : ""

    return (
      <Card className="max-w-2xl mx-auto border-gold/20">
        <CardHeader>
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-1 h-6 w-6 flex-shrink-0 text-green-600" />
            <div className="space-y-1">
              <h2 className="text-2xl font-semibold text-primary">
                {createdSlug}.OurEchoes.org
              </h2>
              {uploadingPortrait ? (
                <p className="flex items-center gap-2 text-xs text-muted-foreground">
                  <EchoesSpinner size="sm" /> Saving cropped portrait...
                </p>
              ) : null}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="rounded-md border border-gold/25 bg-muted/40 px-4 py-3 text-sm">
            <p className="font-medium text-foreground">What happens next</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
              <li>
                You&apos;ll continue to Memorial Setup on{" "}
                <span className="font-medium text-foreground">
                  {createdSlug}.OurEchoes.org
                </span>
                , your private workspace for preparing the memorial.
              </li>
              <li>
                The site starts as a <span className="font-medium text-foreground">draft</span> so
                only you and invited admins see it until you click <em>Publish memorial</em>.
              </li>
              <li>
                When you publish, you&apos;ll immediately receive ready-to-share WhatsApp/email copy, a
                printable funeral-program QR code, and a reusable Family Invite link.
              </li>
            </ul>
          </div>

          <div className="flex flex-col items-stretch gap-3 sm:flex-row">
            <Button
              size="lg"
              disabled={uploadingPortrait}
              className="bg-primary hover:bg-primary/90"
              onClick={() => handleContinueToSetup(createdSlug, adminPath)}
            >
              {uploadingPortrait ? "Finishing portrait upload..." : "Continue to Memorial Setup"}
            </Button>
            <Button asChild size="lg" variant="outline">
              <a href={adminUrl || "#"} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-2 h-4 w-4" />
                Open in a new tab
              </a>
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <>
      <Card className="max-w-2xl mx-auto border-gold/20">
        {personNameDefault ? (
          <CardHeader>
            <p className="text-sm text-muted-foreground">
              Your memorial details from the first step are prefilled below. You can adjust anything before creating.
            </p>
          </CardHeader>
        ) : null}
        <CardContent className={personNameDefault ? undefined : "pt-6"}>
          <form
            action={formAction}
            onSubmit={() =>
              trackCta("submit_create_memorial", { source: "create_form" })
            }
            className="space-y-5"
          >
            <div className="space-y-2">
              <Label htmlFor="personName">Full name</Label>
              <Input
                id="personName"
                name="personName"
                placeholder="Full name"
                value={personName}
                onChange={(e) => setPersonName(e.target.value)}
                required
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="knownAs">Known as (optional)</Label>
                <Input
                  id="knownAs"
                  name="knownAs"
                  placeholder=""
                  defaultValue={knownAsDefault}
                />
                <p className="text-xs text-muted-foreground">
                  Optional day-to-day name used in page headings.
                </p>
              </div>
              <PronounsField initialValue={initialDraft?.pronouns ?? ""} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="siteSlug">Memorial subdomain</Label>
              {suggestedSlugs.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5 pb-1">
                  <span className="text-xs text-muted-foreground mr-1">Suggestions:</span>
                  {suggestedSlugs.map((suggestion) => {
                    const selected = slug === suggestion
                    return (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => {
                          setSlugTouched(true)
                          setSlug(suggestion)
                        }}
                        className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors ${
                          selected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-gold/30 bg-secondary/50 text-foreground hover:border-primary/60"
                        }`}
                      >
                        {suggestion}.OurEchoes.org
                      </button>
                    )
                  })}
                </div>
              ) : null}
              <div className="flex items-stretch rounded-md border border-input bg-background focus-within:ring-2 focus-within:ring-ring/50 focus-within:border-ring overflow-hidden">
                <input
                  id="siteSlug"
                  name="siteSlug"
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true)
                    setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))
                  }}
                  placeholder="name"
                  pattern="[a-z0-9][a-z0-9-]{1,61}[a-z0-9]"
                  required
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  inputMode="url"
                  spellCheck={false}
                  className="min-w-0 flex-1 bg-transparent px-3 py-2 text-base outline-none md:text-sm"
                />
                <span className="flex select-none items-center bg-muted px-3 text-sm text-muted-foreground border-l border-input">
                  .OurEchoes.org
                </span>
              </div>
              {slugStatusContent ?? (
                <p className="text-xs text-muted-foreground">
                  Example: <span className="font-medium">name.OurEchoes.org</span>
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="create-portrait">Front page portrait (optional)</Label>
              <div className="flex flex-wrap items-center gap-4">
                {portraitPreview ? (
                  <div className="relative h-24 w-20 overflow-hidden rounded-full border-2 border-gold/40 bg-secondary/40 shadow-sm">
                    <img
                      src={portraitPreview}
                      alt="Selected portrait preview"
                      className="h-full w-full object-cover object-center"
                    />
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={portraitInputRef}
                    id="create-portrait"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
                    onChange={async (e) => {
                      const f = e.target.files?.[0]
                      if (!f) return
                      if (!f.type.startsWith("image/") && !isHeicFile(f)) {
                        toast.error("Please select a JPG, PNG, WebP, or HEIC image for the portrait.")
                        return
                      }
                      if (isHeicFile(f)) {
                        setPreparingPortrait(true)
                        try {
                          const prepared = await prepareImageForUpload(f)
                          setPendingCropFile(prepared)
                          setCropDialogOpen(true)
                        } catch (err) {
                          const msg =
                            err instanceof Error
                              ? err.message
                              : "Could not convert HEIC photo automatically. Please try a JPG or PNG image."
                          toast.error(msg)
                        } finally {
                          setPreparingPortrait(false)
                        }
                        return
                      }
                      setPendingCropFile(f)
                      setCropDialogOpen(true)
                    }}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={preparingPortrait}
                    onClick={() => portraitInputRef.current?.click()}
                  >
                    <ImagePlus className="mr-2 h-4 w-4" />
                    {preparingPortrait
                      ? "Preparing portrait..."
                      : portraitPreview
                        ? "Change portrait"
                        : "Upload & crop portrait"}
                  </Button>
                  {portraitPreview ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setStagedPortraitFile(null)
                        setStagedDataUrl(null)
                        if (portraitInputRef.current) portraitInputRef.current.value = ""
                        if (typeof window !== "undefined") {
                          try {
                            window.sessionStorage.removeItem(PENDING_CREATE_PORTRAIT_STORAGE_KEY)
                          } catch {
                            // ignore
                          }
                        }
                      }}
                    >
                      <Trash2 className="mr-1.5 h-4 w-4" /> Remove
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="birthDate">Birth date (optional)</Label>
                <Input
                  id="birthDate"
                  name="birthDate"
                  type="date"
                  defaultValue={initialDraft?.birthDate ?? ""}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="deathDate">Passing date (optional)</Label>
                <Input
                  id="deathDate"
                  name="deathDate"
                  type="date"
                  value={deathDate}
                  onChange={(e) => setDeathDate(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="about">About summary (optional)</Label>
              <Textarea
                id="about"
                name="about"
                placeholder="A short summary about this life and legacy."
                className="min-h-[110px]"
              />
            </div>

            <input type="hidden" name="turnstileToken" value={turnstileToken ?? ""} />
            <TurnstileWidget
              onTokenChange={setTurnstileToken}
              resetNonce={turnstileResetNonce}
              className="flex justify-center"
            />

            {state.status === "error" && state.message ? (
              <p
                role="status"
                aria-live="polite"
                className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {state.message}
              </p>
            ) : null}

            <LoadingButton
              type="submit"
              loading={isPending}
              loadingText="Creating memorial site..."
              className="w-full bg-primary hover:bg-primary/90"
            >
              Create memorial site
            </LoadingButton>
          </form>
        </CardContent>
      </Card>

      <ImageCropDialog
        open={cropDialogOpen}
        file={pendingCropFile}
        defaultAspect={4 / 5}
        onCancel={() => {
          setCropDialogOpen(false)
          setPendingCropFile(null)
          if (portraitInputRef.current) portraitInputRef.current.value = ""
        }}
        onConfirm={(croppedFile) => {
          setCropDialogOpen(false)
          setPendingCropFile(null)
          setStagedDataUrl(null)
          setStagedPortraitFile(croppedFile)
        }}
      />
    </>
  )
}
