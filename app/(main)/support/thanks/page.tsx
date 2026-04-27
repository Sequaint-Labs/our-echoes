import Link from "next/link"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { getStripeClient } from "@/lib/stripe/server"
import { DonationSuccessTracker } from "./donation-success-tracker"

type ThanksPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}

function firstParam(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}

function formatAmount(amountCents: number | null, currency: string | null): string {
  if (amountCents === null || !currency) return ""
  try {
    return new Intl.NumberFormat("en-IE", {
      style: "currency",
      currency: currency.toUpperCase(),
    }).format(amountCents / 100)
  } catch {
    return `${(amountCents / 100).toFixed(2)} ${currency.toUpperCase()}`
  }
}

export default async function DonationThanksPage({ searchParams }: ThanksPageProps) {
  const params = (await searchParams) ?? {}
  const sessionId = firstParam(params.session_id)

  if (!sessionId) {
    return (
      <div className="py-12">
        <div className="container mx-auto max-w-2xl px-4">
          <Card>
            <CardHeader>
              <CardTitle>Thank you</CardTitle>
              <CardDescription>
                We couldn&apos;t find a donation reference on this link, but if your payment went through you&apos;ll
                still receive a Stripe receipt by email.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="outline">
                <Link href="/support">Back to Support</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  let body = "We received your payment. A Stripe receipt is on its way to your inbox."
  let amountLabel = ""
  let pending = false
  let amountCents: number | null = null
  let currency: string | null = null
  let paymentStatus: string | null = null

  if (process.env.STRIPE_SECRET_KEY) {
    try {
      const stripe = getStripeClient()
      const session = await stripe.checkout.sessions.retrieve(sessionId, {
        expand: ["payment_intent"],
      })
      amountCents = session.amount_total ?? null
      currency = session.currency ?? null
      paymentStatus = session.payment_status ?? null
      amountLabel = formatAmount(amountCents, currency)
      const paid = paymentStatus === "paid"
      const unpaid = paymentStatus === "unpaid"
      if (unpaid) {
        pending = true
        body =
          "Your bank is still processing this donation. You'll receive a Stripe receipt by email as soon as it clears."
      } else if (!paid) {
        body =
          "We received your checkout session. If your payment was successful, a Stripe receipt is on its way to your inbox."
      }
    } catch (error) {
      console.error("[Donations] Failed to retrieve checkout session for thanks page:", error)
    }
  }

  return (
    <div className="py-12">
      <DonationSuccessTracker
        sessionId={sessionId}
        amountCents={amountCents}
        currency={currency}
        paymentStatus={paymentStatus}
      />
      <div className="container mx-auto max-w-2xl px-4">
        <Card className="border-gold/25">
          <CardHeader>
            <CardTitle className="text-3xl text-primary">
              {pending ? "We're confirming your payment" : "Thank you"}
            </CardTitle>
            <CardDescription>{body}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            {amountLabel ? (
              <p>
                <span className="font-medium text-foreground">Amount:</span> {amountLabel}
              </p>
            ) : null}
            <p>
              <span className="font-medium text-foreground">Reference:</span>{" "}
              <code className="font-mono text-xs">{sessionId}</code>
            </p>
            <p>
              You&apos;ll receive a Stripe receipt by email shortly. Donations support OurEchoes.org as a whole &mdash;
              keeping memorials free and ad-free.
            </p>
            <div className="pt-2">
              <Button asChild variant="outline">
                <Link href="/">Back home</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
