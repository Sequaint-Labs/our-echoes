"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Lock } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { unlockSiteWithPasscodeAction } from "@/lib/privacy/site-access"

type PasscodeGateCardProps = {
  siteId: string
}

export function PasscodeGateCard({ siteId }: PasscodeGateCardProps) {
  const router = useRouter()
  const [passcode, setPasscode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!passcode.trim()) {
      setError("Please enter the memorial passcode.")
      return
    }
    setError(null)
    startTransition(async () => {
      const result = await unlockSiteWithPasscodeAction({
        siteId,
        passcode,
      })
      if (!result.ok) {
        setError(result.error)
        return
      }
      setPasscode("")
      router.refresh()
    })
  }

  return (
    <Card className="mx-auto w-full max-w-md border-gold/30 shadow-sm">
      <CardHeader className="space-y-2 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-secondary/70 text-primary">
          <Lock className="h-5 w-5" />
        </div>
        <CardTitle className="text-2xl text-primary">Private Family Memorial</CardTitle>
        <CardDescription>
          Enter the passcode shared by the family to visit this memorial space.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="memorial-passcode">Memorial passcode</Label>
            <Input
              id="memorial-passcode"
              type="password"
              autoComplete="off"
              placeholder="Enter passcode"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              disabled={isPending}
            />
            {error ? <p className="text-xs text-destructive">{error}</p> : null}
          </div>
          <Button type="submit" className="w-full" disabled={isPending || !passcode.trim()}>
            {isPending ? "Verifying..." : "Enter Memorial"}
          </Button>
        </form>
        <p className="text-center text-xs text-muted-foreground">
          Are you a site steward or invited member?{" "}
          <Link href="/auth/login" className="underline hover:text-primary">
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  )
}
