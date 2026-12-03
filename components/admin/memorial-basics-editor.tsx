"use client"

import Image from "next/image"
import { Check, Loader2, X } from "lucide-react"
import { useEffect, useMemo, useRef, useState, useTransition } from "react"
import { toast } from "sonner"
import { checkSlugAvailability, type SlugAvailability } from "@/app/create/actions"
import { saveMemorialBasics } from "@/app/admin/site-setup/memorial-basics-actions"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { PronounsField } from "@/components/forms/pronouns-field"
import { ImageCropDialog } from "@/components/admin/image-crop-dialog"
import type { MemorialBasics } from "@/lib/site-settings/memorial-basics"
import { createClient } from "@/lib/supabase/client"
import { MEMORIAL_MEDIA_BUCKET } from "@/lib/supabase/storage"

type SlugCheckState =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "current" }
  | { kind: "result"; result: SlugAvailability }

type MemorialBasicsEditorProps = {
  siteId: string
  siteSlug: string
  initial: MemorialBasics
}

export function MemorialBasicsEditor({ siteId, siteSlug, initial }: MemorialBasicsEditorProps) {
  const [slug, setSlug] = useState(siteSlug)
  const [slugCheck, setSlugCheck] = useState<SlugCheckState>({ kind: "current" })
  const slugDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const slugRequestIdRef = useRef(0)
  const [memorialName, setMemorialName] = useState(initial.memorialName ?? "")
  const [memorialKnownAs, setMemorialKnownAs] = useState(initial.memorialKnownAs ?? "")
  const [memorialPronouns, setMemorialPronouns] = useState(initial.memorialPronouns ?? "")
  const [memorialBirthDate, setMemorialBirthDate] = useState(initial.memorialBirthDate ?? "")
  const [memorialDeathDate, setMemorialDeathDate] = useState(initial.memorialDeathDate ?? "")
  const [aboutSummary, setAboutSummary] = useState(initial.aboutSummary ?? "")
  const [heroQuote, setHeroQuote] = useState(initial.heroQuote ?? "")
  const [aboutIntro, setAboutIntro] = useState(initial.aboutIntro ?? "")
  const [aboutBody, setAboutBody] = useState(initial.aboutBody ?? "")
  const [aboutPoemTitle, setAboutPoemTitle] = useState(initial.aboutPoemTitle ?? "")
  const [aboutPoemBody, setAboutPoemBody] = useState(initial.aboutPoemBody ?? "")
  const [aboutPoemAttribution, setAboutPoemAttribution] = useState(initial.aboutPoemAttribution ?? "")
  const [aboutFamilyNote, setAboutFamilyNote] = useState(initial.aboutFamilyNote ?? "")
  const [aboutServiceDetails, setAboutServiceDetails] = useState(initial.aboutServiceDetails ?? "")
  const [footerTributeLine, setFooterTributeLine] = useState(initial.footerTributeLine ?? "")

  const [heroImageUrl, setHeroImageUrl] = useState(initial.heroImageUrl ?? "")
  const [heroFile, setHeroFile] = useState<File | null>(null)
  const [originalHeroFile, setOriginalHeroFile] = useState<File | null>(null)
  const [pendingCropFile, setPendingCropFile] = useState<File | null>(null)
  const [cropDialogOpen, setCropDialogOpen] = useState(false)
  const [showExternalUrl, setShowExternalUrl] = useState(false)
  const [previewBroken, setPreviewBroken] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [aboutImageUrl, setAboutImageUrl] = useState(initial.aboutImageUrl ?? "")
  const [aboutFile, setAboutFile] = useState<File | null>(null)
  const [originalAboutFile, setOriginalAboutFile] = useState<File | null>(null)
  const [pendingAboutCropFile, setPendingAboutCropFile] = useState<File | null>(null)
  const [aboutCropDialogOpen, setAboutCropDialogOpen] = useState(false)
  const [showAboutExternalUrl, setShowAboutExternalUrl] = useState(false)
  const [aboutPreviewBroken, setAboutPreviewBroken] = useState(false)
  const aboutFileInputRef = useRef<HTMLInputElement | null>(null)

  const [isPending, startTransition] = useTransition()
  const hasLifeStoryContent = Boolean(
    initial.aboutImageUrl?.trim()
    || initial.aboutSummary?.trim()
    || initial.heroQuote?.trim()
    || initial.aboutIntro?.trim()
    || initial.aboutBody?.trim()
    || initial.aboutPoemTitle?.trim()
    || initial.aboutPoemBody?.trim()
    || initial.aboutFamilyNote?.trim()
    || initial.footerTributeLine?.trim(),
  )
  const hasServiceDetails = Boolean(initial.aboutServiceDetails?.trim())
  const [lifeStoryOpen, setLifeStoryOpen] = useState(hasLifeStoryContent)
  const [serviceDetailsOpen, setServiceDetailsOpen] = useState(hasServiceDetails)

  const heroFilePreview = useMemo(
    () => (heroFile ? URL.createObjectURL(heroFile) : null),
    [heroFile],
  )
  useEffect(() => {
    if (!heroFilePreview) return
    return () => URL.revokeObjectURL(heroFilePreview)
  }, [heroFilePreview])
  const rawPreview = heroFilePreview ?? heroImageUrl
  const previewUrl = !previewBroken && rawPreview ? rawPreview : ""

  const aboutFilePreview = useMemo(
    () => (aboutFile ? URL.createObjectURL(aboutFile) : null),
    [aboutFile],
  )
  useEffect(() => {
    if (!aboutFilePreview) return
    return () => URL.revokeObjectURL(aboutFilePreview)
  }, [aboutFilePreview])
  const rawAboutPreview = aboutFilePreview ?? aboutImageUrl
  const customAboutPreviewUrl = !aboutPreviewBroken && rawAboutPreview ? rawAboutPreview : ""
  const effectiveAboutPreviewUrl = customAboutPreviewUrl || previewUrl

  useEffect(() => {
    if (slugDebounceRef.current) clearTimeout(slugDebounceRef.current)
    const trimmed = slug.trim().toLowerCase()
    if (!trimmed || trimmed === siteSlug) {
      setSlugCheck({ kind: "current" })
      return
    }
    setSlugCheck({ kind: "checking" })
    const requestId = ++slugRequestIdRef.current
    slugDebounceRef.current = setTimeout(async () => {
      const result = await checkSlugAvailability(trimmed)
      if (requestId !== slugRequestIdRef.current) return
      setSlugCheck({ kind: "result", result })
    }, 350)
    return () => {
      if (slugDebounceRef.current) clearTimeout(slugDebounceRef.current)
    }
  }, [slug, siteSlug])

  const slugStatusContent = useMemo(() => {
    if (slugCheck.kind === "current") {
      return (
        <p className="text-xs text-muted-foreground">
          This is your current subdomain.
        </p>
      )
    }
    if (slugCheck.kind === "checking") {
      return (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" />
          Checking availability...
        </p>
      )
    }
    if (slugCheck.kind === "idle") return null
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

  const slugIsCurrent = slug.trim().toLowerCase() === siteSlug
  const slugIsBlockingSave =
    !slugIsCurrent
    && (slugCheck.kind === "checking"
      || (slugCheck.kind === "result" && slugCheck.result.status !== "available"))

  const handleFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    if (!file) {
      setPendingCropFile(null)
      return
    }
    setOriginalHeroFile(file)
    setPendingCropFile(file)
    setCropDialogOpen(true)
    setPreviewBroken(false)
  }

  const handleCropConfirm = (cropped: File) => {
    setHeroFile(cropped)
    setPendingCropFile(null)
    setCropDialogOpen(false)
    setPreviewBroken(false)
  }

  const handleCropCancel = () => {
    setCropDialogOpen(false)
    setPendingCropFile(null)
    if (!heroFile) {
      setOriginalHeroFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ""
    }
  }

  const handleRecrop = () => {
    if (!originalHeroFile) return
    setPendingCropFile(originalHeroFile)
    setCropDialogOpen(true)
  }

  const handleCropExistingUrl = async () => {
    const url = heroImageUrl.trim()
    if (!url) return
    try {
      const response = await fetch(url, { mode: "cors" })
      if (!response.ok) throw new Error(`Fetch ${response.status}`)
      const blob = await response.blob()
      const ext = (blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg")
      const file = new File([blob], `front-page.${ext}`, {
        type: blob.type || "image/jpeg",
      })
      setOriginalHeroFile(file)
      setPendingCropFile(file)
      setCropDialogOpen(true)
    } catch (error) {
      console.error("Failed to load image for cropping", error)
      toast.error(
        "Couldn't load that image for cropping (it may be on a host that blocks cross-origin reads). Re-upload the file to crop it.",
      )
    }
  }

  const handleRemoveImage = () => {
    setHeroFile(null)
    setOriginalHeroFile(null)
    setPendingCropFile(null)
    setCropDialogOpen(false)
    setHeroImageUrl("")
    setPreviewBroken(false)
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  const handleAboutFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    if (!file) {
      setPendingAboutCropFile(null)
      return
    }
    setOriginalAboutFile(file)
    setPendingAboutCropFile(file)
    setAboutCropDialogOpen(true)
    setAboutPreviewBroken(false)
  }

  const handleAboutCropConfirm = (cropped: File) => {
    setAboutFile(cropped)
    setPendingAboutCropFile(null)
    setAboutCropDialogOpen(false)
    setAboutPreviewBroken(false)
  }

  const handleAboutCropCancel = () => {
    setAboutCropDialogOpen(false)
    setPendingAboutCropFile(null)
    if (!aboutFile) {
      setOriginalAboutFile(null)
      if (aboutFileInputRef.current) aboutFileInputRef.current.value = ""
    }
  }

  const handleAboutRecrop = () => {
    if (!originalAboutFile) return
    setPendingAboutCropFile(originalAboutFile)
    setAboutCropDialogOpen(true)
  }

  const handleCropExistingAboutUrl = async () => {
    const url = aboutImageUrl.trim()
    if (!url) return
    try {
      const response = await fetch(url, { mode: "cors" })
      if (!response.ok) throw new Error(`Fetch ${response.status}`)
      const blob = await response.blob()
      const ext = (blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg")
      const file = new File([blob], `about-portrait.${ext}`, {
        type: blob.type || "image/jpeg",
      })
      setOriginalAboutFile(file)
      setPendingAboutCropFile(file)
      setAboutCropDialogOpen(true)
    } catch (error) {
      console.error("Failed to load About portrait for cropping", error)
      toast.error(
        "Couldn't load that image for cropping (it may be on a host that blocks cross-origin reads). Re-upload the file to crop it.",
      )
    }
  }

  const handleRemoveAboutImage = () => {
    setAboutFile(null)
    setOriginalAboutFile(null)
    setPendingAboutCropFile(null)
    setAboutCropDialogOpen(false)
    setAboutImageUrl("")
    setAboutPreviewBroken(false)
    if (aboutFileInputRef.current) aboutFileInputRef.current.value = ""
  }

  const uploadPortraitFile = async (file: File, folder: "hero" | "about") => {
    const supabase = createClient()
    const {
      data: { user: authedUser },
    } = await supabase.auth.getUser()
    if (!authedUser) {
      throw new Error("You must be signed in to upload an image.")
    }
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase()
    const path = `${authedUser.id}/${folder}/${siteId}-${Date.now()}.${ext}`
    const { error: uploadErr } = await supabase.storage
      .from(MEMORIAL_MEDIA_BUCKET)
      .upload(path, file, { upsert: false })
    if (uploadErr) {
      throw new Error(`Image upload failed: ${uploadErr.message}`)
    }
    const { data: pub } = supabase.storage.from(MEMORIAL_MEDIA_BUCKET).getPublicUrl(path)
    return pub.publicUrl
  }

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!memorialName.trim()) {
      toast.warning("Memorial name is empty — this is shown as the page heading.")
    }

    startTransition(async () => {
      let nextHeroUrl = heroImageUrl
      let nextAboutUrl = aboutImageUrl

      if (heroFile) {
        try {
          nextHeroUrl = await uploadPortraitFile(heroFile, "hero")
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Image upload failed")
          return
        }
      }

      if (aboutFile) {
        try {
          nextAboutUrl = await uploadPortraitFile(aboutFile, "about")
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "About portrait upload failed")
          return
        }
      }

      const result = await saveMemorialBasics({
        siteId,
        siteSlug,
        slug: slug.trim().toLowerCase(),
        memorialName: memorialName.trim(),
        memorialKnownAs: memorialKnownAs.trim(),
        memorialPronouns: memorialPronouns.trim(),
        memorialBirthDate: memorialBirthDate.trim(),
        memorialDeathDate: memorialDeathDate.trim(),
        heroImageUrl: nextHeroUrl.trim(),
        aboutImageUrl: nextAboutUrl.trim(),
        aboutSummary: aboutSummary.trim(),
        heroQuote: heroQuote.trim(),
        aboutIntro: aboutIntro.trim(),
        aboutBody: aboutBody.trim(),
        aboutPoemTitle: aboutPoemTitle.trim(),
        aboutPoemBody: aboutPoemBody.trim(),
        aboutPoemAttribution: aboutPoemAttribution.trim(),
        aboutFamilyNote: aboutFamilyNote.trim(),
        aboutServiceDetails: aboutServiceDetails.trim(),
        footerTributeLine: footerTributeLine.trim(),
      })

      if (!result.ok) {
        toast.error(result.error)
        return
      }

      setHeroImageUrl(nextHeroUrl)
      setHeroFile(null)
      setOriginalHeroFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ""

      setAboutImageUrl(nextAboutUrl)
      setAboutFile(null)
      setOriginalAboutFile(null)
      if (aboutFileInputRef.current) aboutFileInputRef.current.value = ""

      if (result.slugChanged && result.newSlug) {
        toast.success(
          `Subdomain changed to ${result.newSlug}.OurEchoes.org. Redirecting...`,
        )
        const newSlug = result.newSlug
        if (typeof window !== "undefined") {
          const host = window.location.host
          const isLocalhost = /(^|\.)localhost(:\d+)?$/i.test(host)
          if (isLocalhost) {
            const port = window.location.port || "3000"
            window.location.href = `http://${newSlug}.localhost:${port}/admin/site-setup`
          } else {
            window.location.href = `https://${newSlug}.ourechoes.org/admin/site-setup`
          }
          return
        }
      } else if (result.changedKeys.length === 0) {
        toast.success("No changes to save.")
      } else {
        toast.success("Memorial basics saved.")
      }
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Memorial Basics</CardTitle>
        <CardDescription>
          Edit the name, dates, memorial photo, and about page sections shown to visitors.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Memorial photo</Label>
            <div className="flex flex-col gap-3 md:flex-row md:items-start">
              <div className="flex shrink-0 gap-3">
                <div className="flex flex-col items-center gap-1">
                  <div
                    className="relative h-32 w-[6.4rem] overflow-hidden border-2 border-gold/40 bg-secondary/40 shadow"
                    style={{ borderRadius: "50% / 40%" }}
                  >
                    {previewUrl ? (
                      <Image
                        src={previewUrl}
                        alt="Front page oval preview"
                        fill
                        sizes="103px"
                        unoptimized
                        className="object-cover object-center"
                        onError={() => setPreviewBroken(true)}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
                        No image
                      </div>
                    )}
                  </div>
                  <span className="text-11 text-muted-foreground">
                    Front page
                  </span>
                </div>
                <div className="flex flex-col items-center gap-1">
                  <div className="relative h-32 w-32 overflow-hidden rounded-lg border-2 border-gold/40 bg-secondary/40 shadow">
                    {effectiveAboutPreviewUrl ? (
                      <Image
                        src={effectiveAboutPreviewUrl}
                        alt="About page square preview"
                        fill
                        sizes="128px"
                        unoptimized
                        className="object-cover object-center"
                        onError={() => {
                          if (customAboutPreviewUrl) setAboutPreviewBroken(true)
                          else setPreviewBroken(true)
                        }}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
                        No image
                      </div>
                    )}
                  </div>
                  <span className="text-11 text-muted-foreground">
                    {customAboutPreviewUrl ? "About (custom)" : "About page"}
                  </span>
                </div>
              </div>
              <div className="flex-1 space-y-2">
                <Input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFile}
                  disabled={isPending}
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleRemoveImage}
                    disabled={isPending || (!previewUrl && !heroFile)}
                  >
                    Remove image
                  </Button>
                  {originalHeroFile ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleRecrop}
                      disabled={isPending}
                    >
                      Re-crop
                    </Button>
                  ) : heroImageUrl.trim() ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleCropExistingUrl}
                      disabled={isPending}
                    >
                      Crop image
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowExternalUrl((v) => !v)}
                    disabled={isPending}
                  >
                    {showExternalUrl ? "Hide URL field" : "Use external URL"}
                  </Button>
                </div>
                {showExternalUrl ? (
                  <Input
                    type="url"
                    placeholder="https://example.com/image.jpg"
                    value={heroImageUrl}
                    onChange={(e) => {
                      setHeroImageUrl(e.target.value)
                      setHeroFile(null)
                      setOriginalHeroFile(null)
                      setPendingCropFile(null)
                      setCropDialogOpen(false)
                      setPreviewBroken(false)
                      if (fileInputRef.current) fileInputRef.current.value = ""
                    }}
                    disabled={isPending}
                  />
                ) : null}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="siteSlug">Memorial subdomain</Label>
            <div className="flex items-stretch rounded-md border border-input bg-background focus-within:ring-2 focus-within:ring-ring/50 focus-within:border-ring overflow-hidden">
              <input
                id="siteSlug"
                name="siteSlug"
                value={slug}
                onChange={(e) =>
                  setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))
                }
                placeholder="name"
                pattern="[a-z0-9][a-z0-9-]{1,61}[a-z0-9]"
                autoComplete="off"
                inputMode="url"
                spellCheck={false}
                disabled={isPending}
                className="min-w-0 flex-1 bg-transparent px-3 py-2 text-base outline-none md:text-sm"
              />
              <span className="flex select-none items-center bg-muted px-3 text-sm text-muted-foreground border-l border-input">
                .OurEchoes.org
              </span>
            </div>
            {slugStatusContent}
          </div>

          <div className="space-y-2">
            <Label htmlFor="memorialName">Memorial name</Label>
            <Input
              id="memorialName"
              value={memorialName}
              onChange={(e) => setMemorialName(e.target.value)}
              placeholder="Full name"
              disabled={isPending}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="memorialKnownAs">Known as</Label>
            <Input
              id="memorialKnownAs"
              value={memorialKnownAs}
              onChange={(e) => setMemorialKnownAs(e.target.value)}
              placeholder=""
              disabled={isPending}
            />
            <p className="text-xs text-muted-foreground">
              Optional day-to-day name used for personalised links and the brand label. Leave blank to use the full name.
            </p>
          </div>

          <PronounsField
            initialValue={initial.memorialPronouns ?? ""}
            onValueChange={setMemorialPronouns}
            label="Pronouns"
            disabled={isPending}
          />

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="memorialBirthDate">Birth date</Label>
              <Input
                id="memorialBirthDate"
                type="date"
                value={memorialBirthDate}
                onChange={(e) => setMemorialBirthDate(e.target.value)}
                disabled={isPending}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="memorialDeathDate">Passing date</Label>
              <Input
                id="memorialDeathDate"
                type="date"
                value={memorialDeathDate}
                onChange={(e) => setMemorialDeathDate(e.target.value)}
                disabled={isPending}
              />
            </div>
          </div>

          <details
            open={lifeStoryOpen}
            onToggle={(e) => setLifeStoryOpen(e.currentTarget.open)}
            className="rounded-lg border border-border/70 p-4"
          >
            <summary className="cursor-pointer select-none text-base font-medium text-primary">
              2. Life Story, Portrait &amp; Readings (optional)
            </summary>
            <div className="mt-4 space-y-4">
              <div className="space-y-2">
                <Label>About page square portrait (optional)</Label>
                <p className="text-xs text-muted-foreground">
                  Leave blank to reuse the front-page memorial photo, or upload a dedicated square portrait for the About page.
                </p>
                <div className="flex flex-col gap-3 md:flex-row md:items-start">
                  <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-lg border-2 border-gold/40 bg-secondary/40 shadow">
                    {customAboutPreviewUrl ? (
                      <Image
                        src={customAboutPreviewUrl}
                        alt="Dedicated About page portrait preview"
                        fill
                        sizes="112px"
                        unoptimized
                        className="object-cover object-center"
                        onError={() => setAboutPreviewBroken(true)}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center px-2 text-center text-11 text-muted-foreground">
                        Using front-page photo
                      </div>
                    )}
                  </div>
                  <div className="flex-1 space-y-2">
                    <Input
                      ref={aboutFileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleAboutFile}
                      disabled={isPending}
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleRemoveAboutImage}
                        disabled={isPending || (!customAboutPreviewUrl && !aboutFile && !aboutImageUrl)}
                      >
                        Remove About portrait
                      </Button>
                      {originalAboutFile ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleAboutRecrop}
                          disabled={isPending}
                        >
                          Re-crop
                        </Button>
                      ) : aboutImageUrl.trim() ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleCropExistingAboutUrl}
                          disabled={isPending}
                        >
                          Crop image
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowAboutExternalUrl((v) => !v)}
                        disabled={isPending}
                      >
                        {showAboutExternalUrl ? "Hide URL field" : "Use external URL"}
                      </Button>
                    </div>
                    {showAboutExternalUrl ? (
                      <Input
                        type="url"
                        placeholder="https://example.com/about-portrait.jpg"
                        value={aboutImageUrl}
                        onChange={(e) => {
                          setAboutImageUrl(e.target.value)
                          setAboutFile(null)
                          setOriginalAboutFile(null)
                          setPendingAboutCropFile(null)
                          setAboutCropDialogOpen(false)
                          setAboutPreviewBroken(false)
                          if (aboutFileInputRef.current) aboutFileInputRef.current.value = ""
                        }}
                        disabled={isPending}
                      />
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="aboutSummary">About summary</Label>
                <Textarea
                  id="aboutSummary"
                  value={aboutSummary}
                  onChange={(e) => setAboutSummary(e.target.value)}
                  rows={3}
                  disabled={isPending}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="heroQuote">Hero quote</Label>
                <Textarea
                  id="heroQuote"
                  value={heroQuote}
                  onChange={(e) => setHeroQuote(e.target.value)}
                  rows={3}
                  maxLength={2000}
                  placeholder="Optional quote shown beneath the portrait on the homepage."
                  disabled={isPending}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="aboutIntro">About intro</Label>
                <Textarea
                  id="aboutIntro"
                  value={aboutIntro}
                  onChange={(e) => setAboutIntro(e.target.value)}
                  rows={3}
                  maxLength={10000}
                  placeholder="Short paragraph shown next to the portrait on the About page."
                  disabled={isPending}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="aboutBody">Life story</Label>
                <Textarea
                  id="aboutBody"
                  value={aboutBody}
                  onChange={(e) => setAboutBody(e.target.value)}
                  rows={8}
                  maxLength={10000}
                  placeholder="Long-form story. Use blank lines to separate paragraphs."
                  disabled={isPending}
                />
              </div>

              <div className="space-y-3 rounded-lg border border-border/70 bg-muted/20 p-4">
                <div>
                  <h4 className="text-sm font-semibold text-primary">Reading or poem card</h4>
                  <p className="text-xs text-muted-foreground">
                    Optional framed serif reading, prayer, or poem displayed on the About page when the body is filled in.
                  </p>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="aboutPoemTitle">Reading / poem title</Label>
                    <Input
                      id="aboutPoemTitle"
                      value={aboutPoemTitle}
                      onChange={(e) => setAboutPoemTitle(e.target.value)}
                      maxLength={300}
                      placeholder="e.g. Build Me a Son"
                      disabled={isPending}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="aboutPoemAttribution">Author / attribution</Label>
                    <Input
                      id="aboutPoemAttribution"
                      value={aboutPoemAttribution}
                      onChange={(e) => setAboutPoemAttribution(e.target.value)}
                      maxLength={300}
                      placeholder="e.g. General Douglas MacArthur"
                      disabled={isPending}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="aboutPoemBody">Reading / poem body</Label>
                  <Textarea
                    id="aboutPoemBody"
                    value={aboutPoemBody}
                    onChange={(e) => setAboutPoemBody(e.target.value)}
                    rows={7}
                    maxLength={10000}
                    placeholder="Separate stanzas with a blank line."
                    disabled={isPending}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="aboutFamilyNote">Beloved Family note</Label>
                <Textarea
                  id="aboutFamilyNote"
                  value={aboutFamilyNote}
                  onChange={(e) => setAboutFamilyNote(e.target.value)}
                  rows={4}
                  maxLength={5000}
                  placeholder="Optional Beloved Family section shown above Celebration of Life."
                  disabled={isPending}
                />
              </div>

              <div className="space-y-2 border-t pt-4">
                <Label htmlFor="footerTributeLine">Footer family tribute line</Label>
                <Input
                  id="footerTributeLine"
                  value={footerTributeLine}
                  onChange={(e) => setFooterTributeLine(e.target.value)}
                  maxLength={500}
                  placeholder="e.g. A tribute by Elaine, Bryan, Nadine, and John. Made with love."
                  disabled={isPending}
                />
                <p className="text-xs text-muted-foreground">
                  Optional personal dedication shown at the top of this memorial&apos;s footer.
                </p>
              </div>
            </div>
          </details>

          <details
            open={serviceDetailsOpen}
            onToggle={(e) => setServiceDetailsOpen(e.currentTarget.open)}
            className="rounded-lg border border-border/70 p-4"
          >
            <summary className="cursor-pointer select-none text-base font-medium text-primary">
              3. Celebration of Life &amp; Service Details (optional)
            </summary>
            <div className="mt-4 space-y-2">
              <Label htmlFor="aboutServiceDetails">Service &amp; reception details</Label>
              <Textarea
                id="aboutServiceDetails"
                value={aboutServiceDetails}
                onChange={(e) => setAboutServiceDetails(e.target.value)}
                rows={5}
                maxLength={10000}
                placeholder="Date, venue, dress note, or reception details for attending family and friends."
                disabled={isPending}
              />
            </div>
          </details>

          <Button type="submit" disabled={isPending || slugIsBlockingSave}>
            {isPending ? "Saving memorial basics..." : "Save memorial basics"}
          </Button>
        </form>
      </CardContent>
      <ImageCropDialog
        open={cropDialogOpen}
        file={pendingCropFile}
        defaultAspect={4 / 5}
        onCancel={handleCropCancel}
        onConfirm={handleCropConfirm}
      />
      <ImageCropDialog
        open={aboutCropDialogOpen}
        file={pendingAboutCropFile}
        defaultAspect={1}
        onCancel={handleAboutCropCancel}
        onConfirm={handleAboutCropConfirm}
      />
    </Card>
  )
}
