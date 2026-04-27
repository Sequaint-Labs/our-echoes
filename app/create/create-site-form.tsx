"use client"

import { useActionState, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Check, Loader2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { PronounsField } from "@/components/forms/pronouns-field"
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
    if (state.status === "success" && state.siteSlug && state.adminPath) {
      const slug = state.siteSlug
      const adminPath = state.adminPath.split("?")[0] || "/admin/site-setup"
      trackCta("create_memorial", { site_slug: slug, source: "create_form" })
      if (typeof window !== "undefined") {
        const host = window.location.host
        const isLocalhost = /(^|\.)localhost(:\d+)?$/i.test(host)
        if (isLocalhost) {
          const port = window.location.port || "3000"
          window.location.href = `http://${slug}.localhost:${port}${adminPath}`
        } else {
          window.location.href = `https://${slug}.ourechoes.org${adminPath}`
        }
        return
      }
      router.push(state.adminPath)
    }
  }, [state, router])

  const personNameDefault = initialDraft?.personName ?? ""
  const knownAsDefault = initialDraft?.knownAs ?? ""

  const [slug, setSlug] = useState("")
  const [slugCheck, setSlugCheck] = useState<SlugCheckState>({ kind: "idle" })
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const requestIdRef = useRef(0)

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
          <Loader2 className="h-3 w-3 animate-spin" />
          Checking availability...
        </p>
      )
    }
    const r = slugCheck.result
    if (r.status === "available") {
      return (
        <p className="flex items-center gap-1.5 text-xs text-green-700">
          <Check className="h-3 w-3" />
          {slug}.ourechoes.org is available
        </p>
      )
    }
    if (r.status === "taken") {
      return (
        <p className="flex items-center gap-1.5 text-xs text-destructive">
          <X className="h-3 w-3" />
          {slug}.ourechoes.org is already taken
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
                .ourechoes.org
              </span>
            </div>
            {slugStatusContent ?? (
              <p className="text-xs text-muted-foreground">
                Example: <span className="font-medium">name.ourechoes.org</span>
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

          {state.status === "error" && state.message ? (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {state.message}
            </p>
          ) : null}

          {state.status === "success" && state.message ? (
            <div className="rounded-md border border-green-300 bg-green-50 px-3 py-3 text-sm text-green-800">
              <p>{state.message}</p>
              {state.siteSlug ? (
                <p className="mt-1">
                  Reserved host: <span className="font-medium">{state.siteSlug}.ourechoes.org</span>
                </p>
              ) : null}
              {state.adminPath ? (
                <div className="mt-2">
                  <Button asChild size="sm" variant="outline">
                    <Link href={state.adminPath}>Open starter admin setup</Link>
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}

          <Button type="submit" disabled={isPending} className="w-full bg-primary hover:bg-primary/90">
            {isPending ? "Creating memorial site..." : "Create memorial site"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
