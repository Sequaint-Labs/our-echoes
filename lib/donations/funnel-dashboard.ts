import "server-only"

import type { SupabaseClient } from "@supabase/supabase-js"
import {
  buildFunnelKpisFromSummaries,
  summarizeDonationRows,
  summarizeRefundRows,
} from "./funnel-math.mjs"

type AdminClient = SupabaseClient<any, "public", any>

export type FunnelRange = "7d" | "30d" | "90d" | "all"

export const FUNNEL_RANGES: FunnelRange[] = ["7d", "30d", "90d", "all"]

export const PAGE_SIZE = 50

export function parseRange(value: string | string[] | undefined): FunnelRange {
  const v = Array.isArray(value) ? value[0] : value
  if (v === "7d" || v === "30d" || v === "90d" || v === "all") return v
  return "30d"
}

export function parsePage(value: string | string[] | undefined): number {
  const v = Array.isArray(value) ? value[0] : value
  const n = v ? Number.parseInt(v, 10) : 1
  if (!Number.isFinite(n) || n < 1) return 1
  return Math.min(n, 1000)
}

export function rangeStartIso(range: FunnelRange, now = new Date()): string | null {
  if (range === "all") return null
  const days = range === "7d" ? 7 : range === "30d" ? 30 : 90
  const d = new Date(now)
  d.setUTCDate(d.getUTCDate() - days)
  return d.toISOString()
}

export type PageViewRow = {
  id: string
  createdAt: string
  userEmail: string | null
  path: string | null
}

export type PageViewFilter = "all" | "authenticated" | "anonymous"
export type DonationStartedStatusFilter =
  | "all"
  | "requires_payment_method"
  | "requires_confirmation"
  | "requires_action"
  | "processing"
  | "requires_capture"
  | "canceled"
  | "succeeded"
export type DonationSucceededStatusFilter = "all" | "succeeded" | "receipt_failed" | "refunded"

export type DonationStartedRow = {
  id: string
  createdAt: string
  donorEmail: string | null
  amountCents: number
  currency: string
  status: string
  isTest: boolean
  stripeCheckoutSessionId: string | null
  stripePaymentIntentId: string | null
}

export type DonationSucceededRow = {
  id: string
  completedAt: string | null
  donorEmail: string | null
  amountCents: number
  currency: string
  stripeCheckoutSessionId: string | null
  stripePaymentIntentId: string | null
  receiptStatus: string | null
  refundStatus: "partial" | "full" | null
  refundedAmountCents: number | null
  refundedAt: string | null
  isTest: boolean
}

export type FunnelKpis = {
  pageViews: number
  donationsStarted: number
  donationsSucceeded: number
  totalRaisedEurCents: number
  startedToSucceededPct: number | null
  refundedCount: number
  refundedAmountEurCents: number
  refundedRatePct: number | null
}

export type DonationAggregateRow = {
  amount_cents: number
  status: string
  currency: string | null
  is_test: boolean | null
}

export type RefundAggregateRow = {
  refunded_amount: number | null
  refund_status: string | null
  currency: string | null
  is_test: boolean | null
}

async function countPageViews(admin: AdminClient, sinceIso: string | null): Promise<number> {
  let q = admin
    .from("activity_logs")
    .select("id", { count: "exact", head: true })
    .eq("action", "donation_page_viewed")
  if (sinceIso) q = q.gte("created_at", sinceIso)
  const { count, error } = await q
  if (error) throw error
  return count ?? 0
}

async function countDonationsByStatus(
  admin: AdminClient,
  sinceIso: string | null,
  status: "any" | "succeeded",
  includeTestDonations: boolean,
): Promise<{ count: number; sumCents: number }> {
  // donation_intents has small volume; fetch and aggregate in JS to avoid an
  // extra view. amount_cents sum via a second targeted query for succeeded.
  let q = admin
    .from("donation_intents")
    .select("amount_cents, status, currency, is_test, completed_at, created_at")
  if (sinceIso) {
    if (status === "succeeded") q = q.gte("completed_at", sinceIso)
    else q = q.gte("created_at", sinceIso)
  }
  const { data, error } = await q
  if (error) throw error
  return summarizeDonationRows((data ?? []) as DonationAggregateRow[], status, includeTestDonations)
}

// Range semantics for refunds: we count refunds whose ORIGINAL CHARGE
// (donation_intent.completed_at) falls in the selected window — not the
// time the refund event arrived. This keeps Stage 3 detail rows and the
// "Refunded" KPI consistent: a refund processed today for a charge from
// last month does not appear in the current 7d/30d window.
async function countRefundsByOriginalCharge(
  admin: AdminClient,
  sinceIso: string | null,
  includeTestDonations: boolean,
): Promise<{ count: number; refundedSumCents: number }> {
  let q = admin
    .from("donation_receipts")
    .select(
      "refunded_amount, refund_status, currency, is_test, donation_intents!inner(status, completed_at, is_test)",
    )
    .not("refund_status", "is", null)
  if (sinceIso) {
    q = q.gte("donation_intents.completed_at", sinceIso)
  }
  const { data, error } = await q
  if (error) throw error
  type RefundRow = {
    refunded_amount: number | null
    refund_status: string | null
    currency: string | null
    is_test: boolean | null
    donation_intents:
      | { status: string; completed_at: string | null; is_test: boolean | null }
      | Array<{ status: string; completed_at: string | null; is_test: boolean | null }>
      | null
  }
  const summarizedRows: RefundAggregateRow[] = []
  for (const row of ((data ?? []) as unknown as RefundRow[])) {
    if (!row.refund_status) continue
    const intent = Array.isArray(row.donation_intents)
      ? row.donation_intents[0] ?? null
      : row.donation_intents
    if (intent?.status !== "succeeded") continue
    summarizedRows.push({
      refunded_amount: row.refunded_amount,
      refund_status: row.refund_status,
      currency: row.currency,
      is_test: row.is_test ?? intent?.is_test ?? false,
    })
  }
  return summarizeRefundRows(summarizedRows, includeTestDonations)
}

export async function getFunnelKpis(
  admin: AdminClient,
  sinceIso: string | null,
  includeTestDonations = false,
): Promise<FunnelKpis> {
  const [pageViews, started, succeeded, refunds] = await Promise.all([
    countPageViews(admin, sinceIso),
    countDonationsByStatus(admin, sinceIso, "any", includeTestDonations),
    countDonationsByStatus(admin, sinceIso, "succeeded", includeTestDonations),
    countRefundsByOriginalCharge(admin, sinceIso, includeTestDonations),
  ])
  return buildFunnelKpisFromSummaries({ pageViews, started, succeeded, refunds })
}

async function resolveEmailsByUserIds(
  admin: AdminClient,
  userIds: string[],
): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>()
  if (userIds.length === 0) return out
  const unique = Array.from(new Set(userIds))
  // profiles.email may not exist; use auth.admin.listUsers? Safer: hit auth schema via service-role rpc.
  // Fallback: profiles table has full_name only. Use auth.admin to read users.
  // The supabase-js admin helper exposes auth.admin.getUserById.
  await Promise.all(
    unique.map(async (id) => {
      try {
        const { data } = await admin.auth.admin.getUserById(id)
        out.set(id, data?.user?.email ?? null)
      } catch {
        out.set(id, null)
      }
    }),
  )
  return out
}

export async function getPageViewRows(
  admin: AdminClient,
  sinceIso: string | null,
  page: number,
  filter: PageViewFilter = "all",
): Promise<{ rows: PageViewRow[]; hasMore: boolean }> {
  const from = (page - 1) * PAGE_SIZE
  const to = from + PAGE_SIZE
  let q = admin
    .from("activity_logs")
    .select("id, user_id, created_at, details")
    .eq("action", "donation_page_viewed")
    .order("created_at", { ascending: false })
    .range(from, to)
  if (filter === "authenticated") q = q.not("user_id", "is", null)
  if (filter === "anonymous") q = q.is("user_id", null)
  if (sinceIso) q = q.gte("created_at", sinceIso)
  const { data, error } = await q
  if (error) throw error
  const raw = (data ?? []) as Array<{
    id: string
    user_id: string | null
    created_at: string
    details: Record<string, unknown> | null
  }>
  const slice = raw.slice(0, PAGE_SIZE)
  const hasMore = raw.length > PAGE_SIZE
  const userIds = slice.map((r) => r.user_id).filter((v): v is string => Boolean(v))
  const emails = await resolveEmailsByUserIds(admin, userIds)
  const rows: PageViewRow[] = slice.map((r) => ({
    id: r.id,
    createdAt: r.created_at,
    userEmail: r.user_id ? emails.get(r.user_id) ?? null : null,
    path: typeof r.details?.path === "string" ? (r.details.path as string) : null,
  }))
  return { rows, hasMore }
}

export async function getDonationStartedRows(
  admin: AdminClient,
  sinceIso: string | null,
  page: number,
  includeTestDonations = false,
  statusFilter: DonationStartedStatusFilter = "all",
): Promise<{ rows: DonationStartedRow[]; hasMore: boolean }> {
  const from = (page - 1) * PAGE_SIZE
  const to = from + PAGE_SIZE
  let q = admin
    .from("donation_intents")
    .select(
      "id, created_at, donor_email, amount_cents, currency, status, is_test, stripe_checkout_session_id, stripe_payment_intent_id",
    )
    .order("created_at", { ascending: false })
    .range(from, to)
  if (!includeTestDonations) q = q.eq("is_test", false)
  if (statusFilter !== "all") q = q.eq("status", statusFilter)
  if (sinceIso) q = q.gte("created_at", sinceIso)
  const { data, error } = await q
  if (error) throw error
  const raw = (data ?? []) as Array<{
    id: string
    created_at: string
    donor_email: string | null
    amount_cents: number
    currency: string
    status: string
    is_test: boolean
    stripe_checkout_session_id: string | null
    stripe_payment_intent_id: string | null
  }>
  const slice = raw.slice(0, PAGE_SIZE)
  return {
    rows: slice.map((r) => ({
      id: r.id,
      createdAt: r.created_at,
      donorEmail: r.donor_email,
      amountCents: r.amount_cents,
      currency: r.currency,
      status: r.status,
      isTest: r.is_test === true,
      stripeCheckoutSessionId: r.stripe_checkout_session_id,
      stripePaymentIntentId: r.stripe_payment_intent_id,
    })),
    hasMore: raw.length > PAGE_SIZE,
  }
}

export async function getDonationSucceededRows(
  admin: AdminClient,
  sinceIso: string | null,
  page: number,
  includeTestDonations = false,
  statusFilter: DonationSucceededStatusFilter = "all",
): Promise<{ rows: DonationSucceededRow[]; hasMore: boolean }> {
  const from = (page - 1) * PAGE_SIZE
  const to = from + PAGE_SIZE
  const receiptCols =
    "status, refund_status, refunded_amount, refunded_at"
  let q = admin
    .from("donation_intents")
    .select(
      `id, completed_at, donor_email, amount_cents, currency, is_test, stripe_checkout_session_id, stripe_payment_intent_id, donation_receipts!donation_receipts_donation_intent_id_fkey(${receiptCols})`,
    )
    .eq("status", "succeeded")
    .order("completed_at", { ascending: false })
    .range(from, to)
  q = applySucceededStatusFilter(q, statusFilter)
  if (!includeTestDonations) q = q.eq("is_test", false)
  if (sinceIso) q = q.gte("completed_at", sinceIso)
  const { data, error } = await q
  if (error) {
    // The named foreign-key shorthand may not match; retry with the
    // implicit join on the unique constraint donation_intent_id.
    let fallback = admin
      .from("donation_intents")
      .select(
        `id, completed_at, donor_email, amount_cents, currency, is_test, stripe_checkout_session_id, stripe_payment_intent_id, donation_receipts(${receiptCols})`,
      )
      .eq("status", "succeeded")
      .order("completed_at", { ascending: false })
      .range(from, to)
    fallback = applySucceededStatusFilter(fallback, statusFilter)
    if (!includeTestDonations) fallback = fallback.eq("is_test", false)
    if (sinceIso) fallback = fallback.gte("completed_at", sinceIso)
    const result = await fallback
    if (result.error) throw result.error
    return shapeSucceeded(result.data)
  }
  return shapeSucceeded(data)
}

function applySucceededStatusFilter<T extends { eq: Function; not: Function }>(
  query: T,
  statusFilter: DonationSucceededStatusFilter,
): T {
  if (statusFilter === "receipt_failed") {
    return query.eq("donation_receipts.status", "failed") as T
  }
  if (statusFilter === "refunded") {
    return query.not("donation_receipts.refund_status", "is", null) as T
  }
  return query
}

type RawReceipt = {
  status: string | null
  refund_status: "partial" | "full" | null
  refunded_amount: number | null
  refunded_at: string | null
}

function shapeSucceeded(data: unknown): { rows: DonationSucceededRow[]; hasMore: boolean } {
  const raw = (data ?? []) as Array<{
    id: string
    completed_at: string | null
    donor_email: string | null
    amount_cents: number
    currency: string
    stripe_checkout_session_id: string | null
    stripe_payment_intent_id: string | null
    is_test: boolean | null
    donation_receipts: RawReceipt[] | RawReceipt | null
  }>
  const slice = raw.slice(0, PAGE_SIZE)
  return {
    rows: slice.map((r) => {
      const receipt = (Array.isArray(r.donation_receipts)
        ? r.donation_receipts[0] ?? null
        : r.donation_receipts ?? null) as RawReceipt | null
      return {
        id: r.id,
        completedAt: r.completed_at,
        donorEmail: r.donor_email,
        amountCents: r.amount_cents,
        currency: r.currency,
        stripeCheckoutSessionId: r.stripe_checkout_session_id,
        stripePaymentIntentId: r.stripe_payment_intent_id,
        receiptStatus: receipt?.status ?? null,
        refundStatus: receipt?.refund_status ?? null,
        refundedAmountCents:
          typeof receipt?.refunded_amount === "number" ? receipt.refunded_amount : null,
        refundedAt: receipt?.refunded_at ?? null,
        isTest: r.is_test === true,
      }
    }),
    hasMore: raw.length > PAGE_SIZE,
  }
}

export function formatEur(amountCents: number, currency = "eur"): string {
  const code = currency.toUpperCase()
  try {
    return new Intl.NumberFormat("en-IE", {
      style: "currency",
      currency: code,
      minimumFractionDigits: 2,
    }).format(amountCents / 100)
  } catch {
    return `${(amountCents / 100).toFixed(2)} ${code}`
  }
}
