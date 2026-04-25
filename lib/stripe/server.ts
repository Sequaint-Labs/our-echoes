import "server-only"

import Stripe from "stripe"

let cachedStripeClient: Stripe | null = null

function requireEnv(name: "STRIPE_SECRET_KEY" | "STRIPE_WEBHOOK_SECRET"): string {
  const value = process.env[name]
  if (!value) {
    throw new Error(`${name} is not configured.`)
  }
  return value
}

export function getStripeClient(): Stripe {
  if (cachedStripeClient) return cachedStripeClient

  cachedStripeClient = new Stripe(requireEnv("STRIPE_SECRET_KEY"))
  return cachedStripeClient
}

export function getStripeWebhookSecret(): string {
  return requireEnv("STRIPE_WEBHOOK_SECRET")
}
