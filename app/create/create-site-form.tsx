"use client"

import { useActionState, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Check, CheckCircle2, ExternalLink, X } from "lucide-react"
import { EchoesSpinner } from "@/components/loading/echoes-spinner"
import { LoadingButton } from "@/components/loading/loading-button"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { PronounsField } from "@/components/forms/pronouns-field"
import { TurnstileWidget } from "@/components/security/turnstile-widget"
import type { CreateMemorialIntakeDraft } from "@/lib/create-flow/intake-draft"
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

export function CreateSiteForm({ initialDraft }: CreateSiteFormProps) {
  const router = useRouter()
  const [state, formAction, isPending] = useActionState(
    createMemorialSiteAction,
    INITIAL_CREATE_SITE_STATE,
  )

  useEffect(() => {
    if (state.status === "success" && state.siteSlug) {
      trackCta("create_memorial", {
        site_slug: state.siteSlug,
        source: "create_form",
      })
    }
  }, [state.status, state.siteSlug])

  function buildAdminUrl(slug: string, adminPath: string): string {
    const cleanPath = adminPath.split("?")[0] || "/admin/site-setup"
    if (typeof window === "undefined") return cleanPath
    const host = window.location.host
    const isLocalhost = /(^|\.)localhost(:\d+)?$/i.test(host)
    if (isLocalhost) {
      const port = window.location.port || "3000"
      return `http://${slug}.localhost:${port}${cleanPath}`
    }
    return `https://${slug}.ourechoes.org${cleanPath}`
  }

  function handleContinueToSetup(slug: string, adminPath: string) {
    const url = buildAdminUrl(slug, adminPath)
    if (typeof window !== "undefined") {
      window.location.href = url
      return
    }
    router.push(adminPath)
  }

  const personNameDefault = initialDraft?.personName ?? ""
  const knownAsDefault = initialDraft?.knownAs ?? ""

  const [slug, setSlug] = useState("")
  const [slugCheck, setSlugCheck] = useState<SlugCheckState>({ kind: "idle" })
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null)
  const [turnstileResetNonce, setTurnstileResetNonce] = useState(0)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const requestIdRef = useRef(0)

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
    const slug = state.siteSlug
    const adminPath = state.adminPath
    const adminUrl = typeof window !== "undefined" ? buildAdminUrl(slug, adminPath) : ""

    return (
      <Card className="max-w-2xl mx-auto border-gold/20">
        <CardHeader>
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-1 h-6 w-6 flex-shrink-0 text-green-600" />
            <div className="space-y-1">
              <h2 className="text-2xl font-semibold text-primary">
                {slug}.OurEchoes.org
              </h2>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="rounded-md border border-gold/25 bg-muted/40 px-4 py-3 text-sm">
            <p className="font-medium text-foreground">What happens next</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
              <li>
                You&apos;ll be taken to the Memorial Setup page on{" "}
                <span className="font-medium text-foreground">
                  {slug}.OurEchoes.org
                </span>
                . That subdomain is now your private workspace for this memorial.
              </li>
              <li>
                The site is <span className="font-medium text-foreground">unpublished</span> by default
                while you get it ready. Only admins (and you) can see it until you publish from
                Memorial Setup.
              </li>
              <li>
                On the next page you can add a memorial photo, dates, an &ldquo;about&rdquo; summary,
                gallery photos and timeline events.
              </li>
              <li>
                When you&apos;re ready, hit <em>Publish</em> in Memorial Setup and share the link
                with family and friends.
              </li>
            </ul>
          </div>

          <div className="flex flex-col items-stretch gap-3 sm:flex-row">
            <Button
              size="lg"
              className="bg-primary hover:bg-primary/90"
              onClick={() => handleContinueToSetup(slug, adminPath)}
            >
              Continue to Memorial Setup
            </Button>
            <Button asChild size="lg" variant="outline">
              <a href={adminUrl || "#"} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-2 h-4 w-4" />
                Open in a new tab
              </a>
            </Button>
          </div>

          <p className="text-xs text-muted-foreground">
            Tip: bookmark <span className="font-mono">{slug}.OurEchoes.org/admin</span> so you
            can come back to manage this memorial any time.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="max-w-2xl mx-auto border-gold/20">
      {personNameDefault ? (
        <CardHeader>
          <p className="text-sm text-muted-foreground">
            Your memorial details from the first step are prefilled below. You can edit anything before creating.
          </p>
        </CardHeader>
      ) : null}
      <CardContent>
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
              defaultValue={personNameDefault}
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
                Optional day-to-day name used for personalised links. Leave blank to use the full name.
              </p>
            </div>
            <PronounsField initialValue={initialDraft?.pronouns ?? ""} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="siteSlug">Memorial subdomain</Label>
            <div className="flex items-stretch rounded-md border border-input bg-background focus-within:ring-2 focus-within:ring-ring/50 focus-within:border-ring overflow-hidden">
              <input
                id="siteSlug"
                name="siteSlug"
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                placeholder="name"
                pattern="[a-z0-9][a-z0-9-]{1,61}[a-z0-9]"
                required
                autoComplete="off"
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
                defaultValue={initialDraft?.deathDate ?? ""}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="about">About summary (optional)</Label>
            <Textarea
              id="about"
              name="about"
              placeholder="A short summary about this life and legacy."
              className="min-h-[120px]"
            />
          </div>

          <input type="hidden" name="turnstileToken" value={turnstileToken ?? ""} />
          <TurnstileWidget
            onTokenChange={setTurnstileToken}
            resetNonce={turnstileResetNonce}
            className="flex justify-center"
          />

          {state.status === "error" && state.message ? (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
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
  )
}
