"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Check, ImagePlus, Trash2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PronounsField } from "@/components/forms/pronouns-field"
import { ImageCropDialog } from "@/components/admin/image-crop-dialog"
import { EchoesSpinner } from "@/components/loading/echoes-spinner"
import { checkSlugAvailability, type SlugAvailability } from "./actions"
import { suggestMemorialSlugs } from "@/lib/create-flow/slug-suggestions.mjs"
import { isHeicFile } from "@/lib/media/client-image-prep-core.mjs"
import { prepareImageForUpload } from "@/lib/media/client-image-prep"
import {
  buildCreateMemorialDraftPath,
  type CreateMemorialIntakeDraft,
  EMPTY_CREATE_MEMORIAL_DRAFT,
} from "@/lib/create-flow/intake-draft"

export const PENDING_CREATE_PORTRAIT_STORAGE_KEY = "oe_pending_create_portrait"

type PreAuthCreateIntakeProps = {
  initialDraft?: CreateMemorialIntakeDraft
}

async function fileToCompactDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = reject
      el.src = objectUrl
    })
    const maxEdge = 1000
    const scale = Math.min(maxEdge / img.width, maxEdge / img.height, 1)
    const width = Math.max(1, Math.round(img.width * scale))
    const height = Math.max(1, Math.round(img.height * scale))
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("Canvas unavailable")
    ctx.drawImage(img, 0, 0, width, height)
    return canvas.toDataURL("image/jpeg", 0.85)
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

export function PreAuthCreateIntake({ initialDraft }: PreAuthCreateIntakeProps) {
  const router = useRouter()
  const defaults = useMemo(
    () => ({
      ...EMPTY_CREATE_MEMORIAL_DRAFT,
      ...(initialDraft ?? {}),
    }),
    [initialDraft],
  )

  const [personName, setPersonName] = useState(defaults.personName)
  const [knownAs, setKnownAs] = useState(defaults.knownAs)
  const [pronouns, setPronouns] = useState(defaults.pronouns)
  const [birthDate, setBirthDate] = useState(defaults.birthDate)
  const [deathDate, setDeathDate] = useState(defaults.deathDate)
  const [siteSlug, setSiteSlug] = useState(defaults.siteSlug ?? "")
  const [slugTouched, setSlugTouched] = useState(Boolean(defaults.siteSlug))
  const [slugStatus, setSlugStatus] = useState<
    { kind: "idle" } | { kind: "checking" } | { kind: "result"; result: SlugAvailability }
  >({ kind: "idle" })
  const [portraitPreviewUrl, setPortraitPreviewUrl] = useState<string | null>(null)
  const [pendingCropFile, setPendingCropFile] = useState<File | null>(null)
  const [cropDialogOpen, setCropDialogOpen] = useState(false)
  const [preparingPortrait, setPreparingPortrait] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const requestIdRef = useRef(0)

  const suggestedSlugs = useMemo(
    () => suggestMemorialSlugs(personName, deathDate),
    [personName, deathDate],
  )

  useEffect(() => {
    if (slugTouched) return
    setSiteSlug(suggestedSlugs[0] ?? "")
  }, [suggestedSlugs, slugTouched])

  useEffect(() => {
    if (typeof window === "undefined") return
    try {
      const saved = window.sessionStorage.getItem(PENDING_CREATE_PORTRAIT_STORAGE_KEY)
      if (saved && saved.startsWith("data:image/")) {
        setPortraitPreviewUrl(saved)
      }
    } catch {
      // sessionStorage unavailable
    }
  }, [])

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    const trimmed = siteSlug.trim().toLowerCase()
    if (!trimmed) {
      setSlugStatus({ kind: "idle" })
      return
    }
    setSlugStatus({ kind: "checking" })
    const reqId = ++requestIdRef.current
    debounceRef.current = setTimeout(async () => {
      const result = await checkSlugAvailability(trimmed)
      if (reqId !== requestIdRef.current) return
      setSlugStatus({ kind: "result", result })
    }, 350)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [siteSlug])

  async function handlePortraitPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith("image/") && !isHeicFile(file)) {
      setError("Please select an image file (JPG, PNG, WebP, or HEIC) for the portrait.")
      return
    }
    setError(null)
    if (isHeicFile(file)) {
      setPreparingPortrait(true)
      try {
        const prepared = await prepareImageForUpload(file)
        setPendingCropFile(prepared)
        setCropDialogOpen(true)
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Could not convert HEIC photo automatically. Please try a JPG or PNG image."
        setError(message)
      } finally {
        setPreparingPortrait(false)
      }
      return
    }
    setPendingCropFile(file)
    setCropDialogOpen(true)
  }

  async function handleCropConfirm(croppedFile: File) {
    setCropDialogOpen(false)
    setPendingCropFile(null)
    try {
      const dataUrl = await fileToCompactDataUrl(croppedFile)
      setPortraitPreviewUrl(dataUrl)
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(PENDING_CREATE_PORTRAIT_STORAGE_KEY, dataUrl)
      }
    } catch {
      setError("Could not process portrait image cleanly. You can upload it after signing in.")
    }
  }

  function handleRemovePortrait() {
    setPortraitPreviewUrl(null)
    setPendingCropFile(null)
    if (fileInputRef.current) fileInputRef.current.value = ""
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.removeItem(PENDING_CREATE_PORTRAIT_STORAGE_KEY)
      } catch {
        // ignore
      }
    }
  }

  function handleContinue() {
    const normalizedName = personName.trim()
    if (!normalizedName) {
      setError("Please tell us who this memorial is for.")
      return
    }

    const redirectPath = buildCreateMemorialDraftPath({
      personName: normalizedName,
      knownAs: knownAs.trim(),
      pronouns: pronouns.trim(),
      birthDate: birthDate.trim(),
      deathDate: deathDate.trim(),
      siteSlug: siteSlug.trim().toLowerCase(),
    })

    setError(null)
    router.push(`/auth/login?redirect=${encodeURIComponent(redirectPath)}`)
  }

  return (
    <>
      <Card className="mx-auto max-w-2xl border-gold/25">
        <CardHeader>
          <CardTitle className="font-serif text-2xl font-medium text-primary">
            A note from Bryan
          </CardTitle>
          <CardDescription>
            I built OurEchoes.org to make it simple to create a thoughtful memorial space, then invite family and friends
            to keep the story alive together. Begin here — your details and portrait stay saved through quick sign-in.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="personName">Who is this memorial for?</Label>
            <Input
              id="personName"
              name="personName"
              placeholder="Full name"
              value={personName}
              onChange={(event) => {
                setPersonName(event.target.value)
                if (error) setError(null)
              }}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="pre-siteSlug">Memorial web address</Label>
            {suggestedSlugs.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 pb-1">
                <span className="text-xs text-muted-foreground mr-1">Suggestions:</span>
                {suggestedSlugs.map((suggestion) => {
                  const selected = siteSlug === suggestion
                  return (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => {
                        setSlugTouched(true)
                        setSiteSlug(suggestion)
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
                id="pre-siteSlug"
                name="siteSlug"
                value={siteSlug}
                onChange={(e) => {
                  setSlugTouched(true)
                  setSiteSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))
                }}
                placeholder="name"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                inputMode="url"
                className="min-w-0 flex-1 bg-transparent px-3 py-2 text-base outline-none md:text-sm"
              />
              <span className="flex select-none items-center bg-muted px-3 text-sm text-muted-foreground border-l border-input">
                .OurEchoes.org
              </span>
            </div>
            {slugStatus.kind === "checking" ? (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <EchoesSpinner size="sm" /> Checking availability...
              </p>
            ) : slugStatus.kind === "result" ? (
              slugStatus.result.status === "available" ? (
                <p className="flex items-center gap-1.5 text-xs text-green-700">
                  <Check className="h-3 w-3" /> {siteSlug}.OurEchoes.org is available
                </p>
              ) : (
                <p className="flex items-center gap-1.5 text-xs text-destructive">
                  <X className="h-3 w-3" />{" "}
                  {slugStatus.result.status === "taken"
                    ? `${siteSlug}.OurEchoes.org is already taken`
                    : slugStatus.result.message}
                </p>
              )
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="pre-portrait">Front page portrait (optional — you can add or change anytime)</Label>
            <div className="flex flex-wrap items-center gap-4">
              {portraitPreviewUrl ? (
                <div className="relative h-24 w-20 overflow-hidden rounded-full border-2 border-gold/40 bg-secondary/40 shadow-sm">
                  <img
                    src={portraitPreviewUrl}
                    alt="Selected portrait preview"
                    className="h-full w-full object-cover object-center"
                  />
                </div>
              ) : null}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  id="pre-portrait"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
                  onChange={handlePortraitPick}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={preparingPortrait}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImagePlus className="mr-2 h-4 w-4" />
                  {preparingPortrait
                    ? "Preparing portrait..."
                    : portraitPreviewUrl
                      ? "Change portrait"
                      : "Upload & crop portrait"}
                </Button>
                {portraitPreviewUrl ? (
                  <Button type="button" variant="ghost" size="sm" onClick={handleRemovePortrait}>
                    <Trash2 className="mr-1.5 h-4 w-4" /> Remove
                  </Button>
                ) : null}
              </div>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="knownAs">Known as (optional)</Label>
              <Input
                id="knownAs"
                name="knownAs"
                placeholder=""
                value={knownAs}
                onChange={(event) => setKnownAs(event.target.value)}
              />
            </div>
            <PronounsField
              initialValue={defaults.pronouns}
              onValueChange={setPronouns}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="birthDate">Birth date (optional)</Label>
              <Input
                id="birthDate"
                name="birthDate"
                type="date"
                value={birthDate}
                onChange={(event) => setBirthDate(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="deathDate">Passing date (optional)</Label>
              <Input
                id="deathDate"
                name="deathDate"
                type="date"
                value={deathDate}
                onChange={(event) => setDeathDate(event.target.value)}
              />
            </div>
          </div>

          {error ? (
            <p
              role="status"
              aria-live="polite"
              className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
          ) : null}

          <Button type="button" className="w-full bg-primary hover:bg-primary/90" onClick={handleContinue}>
            Continue to Sign In
          </Button>
        </CardContent>
      </Card>

      <ImageCropDialog
        open={cropDialogOpen}
        file={pendingCropFile}
        defaultAspect={4 / 5}
        onCancel={() => {
          setCropDialogOpen(false)
          setPendingCropFile(null)
          if (fileInputRef.current) fileInputRef.current.value = ""
        }}
        onConfirm={handleCropConfirm}
      />
    </>
  )
}
