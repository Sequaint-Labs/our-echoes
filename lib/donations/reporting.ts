import type { SupabaseClient } from "@supabase/supabase-js"
import { hasMemorialManagementRole, hasPlatformManagementRole } from "@/lib/authz/memberships"
import { createAdminClient } from "@/lib/supabase/admin"

type AnySupabaseClient = SupabaseClient<any, "public", any>

type DonationStatus = "created" | "pending" | "succeeded" | "failed" | "canceled"

export type DonationReportingSnapshot = {
  totals: {
    succeeded_amount_cents: number
    succeeded_count: number
    failed_count: number
    pending_count: number
  }
  webhook: {
    retryable_failures: number
    terminal_failures: number
    processing_count: number
  }
}

function summarizeDonationStatuses(rows: Array<{ status: DonationStatus; amount_cents: number }>) {
  return rows.reduce(
    (acc, row) => {
      if (row.status === "succeeded") {
        acc.succeeded_amount_cents += row.amount_cents
        acc.succeeded_count += 1
      } else if (row.status === "failed") {
        acc.failed_count += 1
      } else if (row.status === "created" || row.status === "pending") {
        acc.pending_count += 1
      }
      return acc
    },
    {
      succeeded_amount_cents: 0,
      succeeded_count: 0,
      failed_count: 0,
      pending_count: 0,
    },
  )
}

function summarizeWebhookStates(rows: Array<{ processing_state: string }>) {
  return rows.reduce(
    (acc, row) => {
      if (row.processing_state === "retryable_error") {
        acc.retryable_failures += 1
      } else if (row.processing_state === "non_retryable_error") {
        acc.terminal_failures += 1
      } else if (row.processing_state === "processing") {
        acc.processing_count += 1
      }
      return acc
    },
    {
      retryable_failures: 0,
      terminal_failures: 0,
      processing_count: 0,
    },
  )
}

export async function getDonationReportingSnapshotForSite(
  supabase: AnySupabaseClient,
  userId: string,
  siteId: string,
): Promise<DonationReportingSnapshot> {
  const [canManagePlatform, canManageMemorial] = await Promise.all([
    hasPlatformManagementRole(supabase, userId),
    hasMemorialManagementRole(supabase, userId, siteId),
  ])

  if (!canManagePlatform && !canManageMemorial) {
    throw new Error("You do not have permission to access donation reporting.")
  }

  const admin = createAdminClient()

  const [{ data: donationRows, error: donationError }, { data: webhookRows, error: webhookError }] =
    await Promise.all([
      admin
        .from("donation_intents")
        .select("status, amount_cents")
        .eq("site_id", siteId),
      admin
        .from("donation_webhook_events")
        .select("processing_state")
        .eq("site_id", siteId),
    ])

  if (donationError) throw donationError
  if (webhookError) throw webhookError

  return {
    totals: summarizeDonationStatuses((donationRows ?? []) as Array<{ status: DonationStatus; amount_cents: number }>),
    webhook: summarizeWebhookStates((webhookRows ?? []) as Array<{ processing_state: string }>),
  }
}
