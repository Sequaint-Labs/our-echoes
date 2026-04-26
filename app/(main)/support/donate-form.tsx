"use client"

import { useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

const PRESET_AMOUNTS_EUR = [5, 10, 25, 50] as const
const MIN_AMOUNT_EUR = 1
const MAX_AMOUNT_EUR = 50_000

function eurosToCents(value: number): number {
  return Math.round(value * 100)
}

function formatEur(amountEur: number): string {
  return new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(amountEur)
}

export function DonateForm() {
  const [presetEur, setPresetEur] = useState<number | null>(10)
  const [customEur, setCustomEur] = useState<string>("")
  const [donorName, setDonorName] = useState("")
  const [donorEmail, setDonorEmail] = useState("")
  const [message, setMessage] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const customNumber = Number.parseFloat(customEur)
  const usingCustom = customEur.trim().length > 0
  const effectiveEur = usingCustom
    ? Number.isFinite(customNumber) && customNumber > 0
      ? customNumber
      : null
    : presetEur

  function validate(): { ok: true; amountCents: number } | { ok: false; error: string } {
    if (effectiveEur === null) {
      return { ok: false, error: "Please choose or enter an amount." }
    }
    if (effectiveEur < MIN_AMOUNT_EUR) {
      return { ok: false, error: `Minimum donation is ${formatEur(MIN_AMOUNT_EUR)}.` }
    }
    if (effectiveEur > MAX_AMOUNT_EUR) {
      return { ok: false, error: `Maximum online donation is ${formatEur(MAX_AMOUNT_EUR)}.` }
    }
    if (donorEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(donorEmail.trim())) {
      return { ok: false, error: "That email address doesn't look right." }
    }
    return { ok: true, amountCents: eurosToCents(effectiveEur) }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const validation = validate()
    if (!validation.ok) {
      setError(validation.error)
      return
    }
    setSubmitting(true)
    try {
      const response = await fetch("/api/donations/create-session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          amountCents: validation.amountCents,
          donorName: donorName.trim() || undefined,
          donorEmail: donorEmail.trim() || undefined,
          message: message.trim() || undefined,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok || !payload?.ok || !payload?.url) {
        throw new Error(payload?.error || `Request failed (${response.status})`)
      }
      window.location.assign(payload.url as string)
    } catch (err) {
      console.error("[Donations] checkout failed:", err)
      setError("Something went wrong starting your donation. Please try again.")
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="space-y-2">
        <Label className="text-sm font-medium">Choose an amount</Label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {PRESET_AMOUNTS_EUR.map((amount) => {
            const active = !usingCustom && presetEur === amount
            return (
              <button
                key={amount}
                type="button"
                onClick={() => {
                  setPresetEur(amount)
                  setCustomEur("")
                }}
                className={cn(
                  "rounded-md border px-4 py-3 text-base font-medium transition-colors",
                  active
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-background hover:border-primary/50",
                )}
              >
                {formatEur(amount)}
              </button>
            )
          })}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="donation-custom-amount">Or enter a custom amount (EUR)</Label>
        <Input
          id="donation-custom-amount"
          type="number"
          inputMode="decimal"
          min={MIN_AMOUNT_EUR}
          max={MAX_AMOUNT_EUR}
          step="1"
          placeholder="e.g. 15"
          value={customEur}
          onChange={(event) => {
            setCustomEur(event.target.value)
            setPresetEur(null)
          }}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="donation-name">Your name (optional)</Label>
          <Input
            id="donation-name"
            type="text"
            autoComplete="name"
            value={donorName}
            onChange={(event) => setDonorName(event.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="donation-email">Email for receipt (optional)</Label>
          <Input
            id="donation-email"
            type="email"
            autoComplete="email"
            value={donorEmail}
            onChange={(event) => setDonorEmail(event.target.value)}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="donation-message">Message (optional)</Label>
        <Textarea
          id="donation-message"
          rows={3}
          placeholder="In memory of..."
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          maxLength={2000}
        />
      </div>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <Button type="submit" disabled={submitting} className="w-full sm:w-auto">
        {submitting ? "Redirecting to Stripe..." : "Donate via Stripe"}
      </Button>

      <p className="text-xs text-muted-foreground">
        You&apos;ll be redirected to Stripe to complete your donation securely. We never see your card details.
      </p>
    </form>
  )
}
