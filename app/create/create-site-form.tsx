"use client"

import { useActionState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { CreateMemorialIntakeDraft } from "@/lib/create-flow/intake-draft"
import {
  createMemorialSiteAction,
  INITIAL_CREATE_SITE_STATE,
} from "./actions"

type CreateSiteFormProps = {
  initialDraft?: CreateMemorialIntakeDraft
}

export function CreateSiteForm({ initialDraft }: CreateSiteFormProps) {
  const [state, formAction, isPending] = useActionState(
    createMemorialSiteAction,
    INITIAL_CREATE_SITE_STATE,
  )
  const personNameDefault = initialDraft?.personName ?? ""
  const siteNameDefault = personNameDefault ? `Remembering ${personNameDefault}` : ""

  return (
    <Card className="max-w-2xl mx-auto border-gold/20">
      <CardHeader>
        <CardTitle>Create a Memorial Site</CardTitle>
        <CardDescription>
          Reserve a subdomain and start with a seeded memorial template you can edit immediately.
        </CardDescription>
        {personNameDefault ? (
          <p className="text-sm text-muted-foreground">
            Your memorial details from the first step are prefilled below. You can edit anything before creating.
          </p>
        ) : null}
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="siteName">Memorial site title</Label>
            <Input
              id="siteName"
              name="siteName"
              placeholder="Remembering Peter Nelson"
              defaultValue={siteNameDefault}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="personName">Remembered person name</Label>
            <Input
              id="personName"
              name="personName"
              placeholder="Peter Norman Tudhope Nelson"
              defaultValue={personNameDefault}
              required
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="relation">Your relation (optional)</Label>
              <Input
                id="relation"
                name="relation"
                placeholder="Father, friend, partner..."
                defaultValue={initialDraft?.relation ?? ""}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pronouns">Pronouns (optional)</Label>
              <Input
                id="pronouns"
                name="pronouns"
                placeholder="she/her, he/him, they/them"
                defaultValue={initialDraft?.pronouns ?? ""}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="siteSlug">Memorial subdomain slug</Label>
            <Input
              id="siteSlug"
              name="siteSlug"
              placeholder="peter"
              pattern="[a-z0-9][a-z0-9-]{1,61}[a-z0-9]"
              required
            />
            <p className="text-xs text-muted-foreground">
              Will be used as <span className="font-medium">your-slug.ourechoes.org</span>.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="birthDate">Birth date (optional)</Label>
              <Input
                id="birthDate"
                name="birthDate"
                placeholder="1952-06-14"
                defaultValue={initialDraft?.birthDate ?? ""}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="deathDate">Passing date (optional)</Label>
              <Input
                id="deathDate"
                name="deathDate"
                placeholder="2026-03-24"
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
