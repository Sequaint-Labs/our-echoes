"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  buildCreateMemorialDraftPath,
  type CreateMemorialIntakeDraft,
  EMPTY_CREATE_MEMORIAL_DRAFT,
} from "@/lib/create-flow/intake-draft"

type PreAuthCreateIntakeProps = {
  initialDraft?: CreateMemorialIntakeDraft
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
  const [relation, setRelation] = useState(defaults.relation)
  const [pronouns, setPronouns] = useState(defaults.pronouns)
  const [birthDate, setBirthDate] = useState(defaults.birthDate)
  const [deathDate, setDeathDate] = useState(defaults.deathDate)
  const [error, setError] = useState<string | null>(null)

  function handleContinue() {
    const normalizedName = personName.trim()
    if (!normalizedName) {
      setError("Please tell us who this memorial is for.")
      return
    }

    const redirectPath = buildCreateMemorialDraftPath({
      personName: normalizedName,
      relation: relation.trim(),
      pronouns: pronouns.trim(),
      birthDate: birthDate.trim(),
      deathDate: deathDate.trim(),
    })

    setError(null)
    router.push(`/auth/login?redirect=${encodeURIComponent(redirectPath)}`)
  }

  return (
    <Card className="mx-auto max-w-2xl border-gold/20">
      <CardHeader>
        <CardTitle>A note from Bryan</CardTitle>
        <CardDescription>
          I built Our Echoes to make it simple to create a thoughtful memorial space, then hand it to family and friends
          to keep the story alive together.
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

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="relation">Your relation (optional)</Label>
            <Input
              id="relation"
              name="relation"
              placeholder="Father, friend, partner..."
              value={relation}
              onChange={(event) => setRelation(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pronouns">Pronouns (optional)</Label>
            <Input
              id="pronouns"
              name="pronouns"
              placeholder="she/her, he/him, they/them"
              value={pronouns}
              onChange={(event) => setPronouns(event.target.value)}
            />
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="birthDate">Birth date (optional)</Label>
            <Input
              id="birthDate"
              name="birthDate"
              placeholder="1952-06-14"
              value={birthDate}
              onChange={(event) => setBirthDate(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="deathDate">Passing date (optional)</Label>
            <Input
              id="deathDate"
              name="deathDate"
              placeholder="2026-03-24"
              value={deathDate}
              onChange={(event) => setDeathDate(event.target.value)}
            />
          </div>
        </div>

        {error ? (
          <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <Button type="button" className="w-full bg-primary hover:bg-primary/90" onClick={handleContinue}>
          Continue to Sign In
        </Button>
      </CardContent>
    </Card>
  )
}
