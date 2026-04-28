import { redirect } from "next/navigation"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { FormSubmitLoadingButton } from "@/components/loading/form-submit-loading-button"
import { NavigationLoadingButton } from "@/components/loading/navigation-loading-button"
import { hasPlatformManagementRole } from "@/lib/authz/memberships"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { setDonationTestFlagAction } from "./actions"
import {
  buildDonationsHref,
  parseDonationsPageState,
  resolveDonationsSearchParams,
} from "./query-params.mjs"
import {
  FUNNEL_RANGES,
  type DonationStartedStatusFilter,
  type DonationSucceededStatusFilter,
  type PageViewFilter,
  formatEur,
  getDonationStartedRows,
  getDonationSucceededRows,
  getFunnelKpis,
  getPageViewRows,
  parsePage,
  parseRange,
  rangeStartIso,
  type FunnelRange,
} from "@/lib/donations/funnel-dashboard"

type DonationsPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}

const RANGE_LABEL: Record<FunnelRange, string> = {
  "7d": "7d",
  "30d": "30d",
  "90d": "90d",
  all: "All time",
}

const STAGE_1_FILTERS: Array<{ value: PageViewFilter; label: string }> = [
  { value: "all", label: "All visitors" },
  { value: "authenticated", label: "Signed in" },
  { value: "anonymous", label: "Anonymous" },
]

const STAGE_2_STATUS_FILTERS: Array<{ value: DonationStartedStatusFilter; label: string }> = [
  { value: "all", label: "All statuses" },
  { value: "requires_payment_method", label: "Requires payment method" },
  { value: "requires_confirmation", label: "Requires confirmation" },
  { value: "requires_action", label: "Requires action" },
  { value: "processing", label: "Processing" },
  { value: "requires_capture", label: "Requires capture" },
  { value: "canceled", label: "Canceled" },
  { value: "succeeded", label: "Succeeded" },
]

const STAGE_3_STATUS_FILTERS: Array<{ value: DonationSucceededStatusFilter; label: string }> = [
  { value: "all", label: "All outcomes" },
  { value: "succeeded", label: "Succeeded only" },
  { value: "receipt_failed", label: "Receipt failed" },
  { value: "refunded", label: "Refunded" },
]

function fmtTimestamp(value: string | null | undefined): string {
  if (!value) return "—"
  try {
    return new Date(value).toLocaleString("en-IE", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
  } catch {
    return value
  }
}

function shortId(id: string | null): string {
  if (!id) return "—"
  return id.length > 18 ? `${id.slice(0, 14)}…${id.slice(-4)}` : id
}

export default async function DonationsFunnelPage({ searchParams }: DonationsPageProps) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect("/auth/login?redirect=/platform-admin/donations")
  }

  const canManagePlatform = await hasPlatformManagementRole(supabase, user.id)
  if (!canManagePlatform) {
    redirect("/admin")
  }

  let admin: ReturnType<typeof createAdminClient>
  try {
    admin = createAdminClient()
  } catch {
    return (
      <div className="space-y-6">
        <div className="pl-12 md:pl-0">
          <h1 className="text-3xl font-semibold text-primary">Donations</h1>
          <p className="text-muted-foreground">
            Service-role credentials are required for the donations dashboard.
          </p>
        </div>
      </div>
    )
  }

  const params = await resolveDonationsSearchParams(searchParams)
  const pageState = parseDonationsPageState(params)
  const range = parseRange(pageState.range)
  const showTestDonations = pageState.showTests
  const sinceIso = rangeStartIso(range)

  const pvPage = parsePage(String(pageState.pvPage))
  const startedPage = parsePage(String(pageState.startedPage))
  const succeededPage = parsePage(String(pageState.succeededPage))

  const [kpis, pageViews, started, succeeded] = await Promise.all([
    getFunnelKpis(admin, sinceIso, false),
    getPageViewRows(admin, sinceIso, pvPage, pageState.pvFilter),
    getDonationStartedRows(
      admin,
      sinceIso,
      startedPage,
      showTestDonations,
      pageState.startedStatus,
    ),
    getDonationSucceededRows(
      admin,
      sinceIso,
      succeededPage,
      showTestDonations,
      pageState.succeededStatus,
    ),
  ])

  const conversionLabel =
    kpis.startedToSucceededPct === null ? "—" : `${kpis.startedToSucceededPct}%`

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 pl-12 md:pl-0 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-primary">Donations</h1>
          <p className="text-muted-foreground">
            Funnel: page views → donations started → donations succeeded ({RANGE_LABEL[range]}).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {FUNNEL_RANGES.map((r) => (
            <NavigationLoadingButton
              key={r}
              size="sm"
              variant={range === r ? "default" : "outline"}
              href={buildDonationsHref(pageState, { range: r })}
              loadingText="Loading range..."
            >
              {RANGE_LABEL[r]}
            </NavigationLoadingButton>
          ))}
          <NavigationLoadingButton
            size="sm"
            variant={showTestDonations ? "secondary" : "outline"}
            href={buildDonationsHref(pageState, { showTests: !showTestDonations })}
            loadingText="Updating..."
          >
            {showTestDonations ? "Hide test donations" : "Show test donations"}
          </NavigationLoadingButton>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Page views</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold text-primary">{kpis.pageViews}</p>
            <p className="text-xs text-muted-foreground">/support visits</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Donations started</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold text-primary">{kpis.donationsStarted}</p>
            <p className="text-xs text-muted-foreground">Stripe Checkout sessions</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Donations succeeded</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold text-primary">{kpis.donationsSucceeded}</p>
            <p className="text-xs text-muted-foreground">Confirmed by Stripe webhook</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total raised (EUR)</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold text-primary">
              {formatEur(kpis.totalRaisedEurCents, "eur")}
            </p>
            <p className="text-xs text-muted-foreground">Sum of succeeded EUR donations</p>
            <p className="text-xs text-muted-foreground">
              KPI cards always exclude test donations.
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-1 rounded-md border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
        <div>
          Started → Succeeded:{" "}
          <span className="font-semibold text-foreground">{conversionLabel}</span>
          {kpis.donationsStarted > 0 ? (
            <span>
              {" "}
              ({kpis.donationsSucceeded} of {kpis.donationsStarted})
            </span>
          ) : null}
        </div>
        <div>
          Refunded:{" "}
          <span className="font-semibold text-foreground">
            {formatEur(kpis.refundedAmountEurCents, "eur")}
          </span>{" "}
          ({kpis.refundedCount} donation{kpis.refundedCount === 1 ? "" : "s"}
          {kpis.refundedRatePct === null ? "" : `, ${kpis.refundedRatePct}%`})
        </div>
      </div>

      {/* Stage 1: Page views */}
      <Card>
        <CardHeader>
          <CardTitle>Stage 1 · Page views</CardTitle>
          <CardDescription>
            Visits to the donation surfaces. Logged client-side on /support to avoid RSC re-renders.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="mb-3 flex flex-wrap gap-2">
            {STAGE_1_FILTERS.map((option) => (
              <NavigationLoadingButton
                key={option.value}
                size="sm"
                variant={pageState.pvFilter === option.value ? "default" : "outline"}
                href={buildDonationsHref(
                  pageState,
                  { pvFilter: option.value },
                  ["pvPage"],
                )}
                loadingText="Applying filter..."
              >
                {option.label}
              </NavigationLoadingButton>
            ))}
          </div>
          {pageViews.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No page views recorded for this range yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="px-2 py-2 font-medium">When</th>
                    <th className="px-2 py-2 font-medium">User</th>
                    <th className="px-2 py-2 font-medium">Path</th>
                  </tr>
                </thead>
                <tbody>
                  {pageViews.rows.map((row) => (
                    <tr key={row.id} className="border-b">
                      <td className="px-2 py-2">{fmtTimestamp(row.createdAt)}</td>
                      <td className="px-2 py-2">{row.userEmail ?? "Anonymous"}</td>
                      <td className="px-2 py-2 font-mono text-xs">{row.path ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <PaginationLinks
            currentPage={pvPage}
            hasMore={pageViews.hasMore}
            buildHref={(p) => buildDonationsHref(pageState, { pvPage: p })}
          />
        </CardContent>
      </Card>

      {/* Stage 2: Donations started */}
      <Card>
        <CardHeader>
          <CardTitle>Stage 2 · Donations started</CardTitle>
          <CardDescription>
            Stripe Checkout sessions created via /api/donations/create-session.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="mb-3 flex flex-wrap gap-2">
            {STAGE_2_STATUS_FILTERS.map((option) => (
              <NavigationLoadingButton
                key={option.value}
                size="sm"
                variant={pageState.startedStatus === option.value ? "default" : "outline"}
                href={buildDonationsHref(
                  pageState,
                  { startedStatus: option.value },
                  ["startedPage"],
                )}
                loadingText="Applying filter..."
              >
                {option.label}
              </NavigationLoadingButton>
            ))}
          </div>
          {started.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No donations have been started yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="px-2 py-2 font-medium">When</th>
                    <th className="px-2 py-2 font-medium">Donor email</th>
                    <th className="px-2 py-2 font-medium">Country</th>
                    <th className="px-2 py-2 font-medium">Amount</th>
                    <th className="px-2 py-2 font-medium">Status</th>
                    <th className="px-2 py-2 font-medium">Kind</th>
                    <th className="px-2 py-2 font-medium">Session</th>
                    <th className="px-2 py-2 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {started.rows.map((row) => (
                    <tr key={row.id} className="border-b">
                      <td className="px-2 py-2">{fmtTimestamp(row.createdAt)}</td>
                      <td className="px-2 py-2">{row.donorEmail ?? "Anonymous"}</td>
                      <td className="px-2 py-2 text-muted-foreground">—</td>
                      <td className="px-2 py-2">
                        {formatEur(row.amountCents, row.currency)}
                      </td>
                      <td className="px-2 py-2 capitalize">{row.status}</td>
                      <td className="px-2 py-2">
                        {row.isTest ? (
                          <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                            Test
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">Live</span>
                        )}
                      </td>
                      <td className="px-2 py-2 font-mono text-xs">
                        {shortId(row.stripeCheckoutSessionId)}
                      </td>
                      <td className="px-2 py-2">
                        <form action={setDonationTestFlagAction}>
                          <input type="hidden" name="donationIntentId" value={row.id} />
                          <input type="hidden" name="nextIsTest" value={row.isTest ? "false" : "true"} />
                          <FormSubmitLoadingButton
                            type="submit"
                            size="sm"
                            variant="outline"
                            loadingText="Saving..."
                          >
                            {row.isTest ? "Mark live" : "Mark test"}
                          </FormSubmitLoadingButton>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <PaginationLinks
            currentPage={startedPage}
            hasMore={started.hasMore}
            buildHref={(p) => buildDonationsHref(pageState, { startedPage: p })}
          />
        </CardContent>
      </Card>

      {/* Stage 3: Donations succeeded */}
      <Card>
        <CardHeader>
          <CardTitle>Stage 3 · Donations succeeded</CardTitle>
          <CardDescription>
            Confirmed by Stripe webhook (checkout.session.completed / async_payment_succeeded).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="mb-3 flex flex-wrap gap-2">
            {STAGE_3_STATUS_FILTERS.map((option) => (
              <NavigationLoadingButton
                key={option.value}
                size="sm"
                variant={pageState.succeededStatus === option.value ? "default" : "outline"}
                href={buildDonationsHref(
                  pageState,
                  { succeededStatus: option.value },
                  ["succeededPage"],
                )}
                loadingText="Applying filter..."
              >
                {option.label}
              </NavigationLoadingButton>
            ))}
          </div>
          {succeeded.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No succeeded donations recorded for this range yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="px-2 py-2 font-medium">When</th>
                    <th className="px-2 py-2 font-medium">Donor email</th>
                    <th className="px-2 py-2 font-medium">Country</th>
                    <th className="px-2 py-2 font-medium">Amount</th>
                    <th className="px-2 py-2 font-medium">Status</th>
                    <th className="px-2 py-2 font-medium">Kind</th>
                    <th className="px-2 py-2 font-medium">Payment intent</th>
                    <th className="px-2 py-2 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {succeeded.rows.map((row) => (
                    <tr key={row.id} className="border-b">
                      <td className="px-2 py-2">{fmtTimestamp(row.completedAt)}</td>
                      <td className="px-2 py-2">{row.donorEmail ?? "Anonymous"}</td>
                      <td className="px-2 py-2 text-muted-foreground">—</td>
                      <td className="px-2 py-2">
                        {formatEur(row.amountCents, row.currency)}
                        {row.refundStatus && row.refundedAmountCents ? (
                          <span className="ml-1 text-xs text-muted-foreground">
                            (refunded {formatEur(row.refundedAmountCents, row.currency)})
                          </span>
                        ) : null}
                      </td>
                      <td className="px-2 py-2">
                        <RefundStatusPill
                          refundStatus={row.refundStatus}
                          receiptStatus={row.receiptStatus}
                        />
                      </td>
                      <td className="px-2 py-2">
                        {row.isTest ? (
                          <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                            Test
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">Live</span>
                        )}
                      </td>
                      <td className="px-2 py-2 font-mono text-xs">
                        {shortId(row.stripePaymentIntentId)}
                      </td>
                      <td className="px-2 py-2">
                        <form action={setDonationTestFlagAction}>
                          <input type="hidden" name="donationIntentId" value={row.id} />
                          <input type="hidden" name="nextIsTest" value={row.isTest ? "false" : "true"} />
                          <FormSubmitLoadingButton
                            type="submit"
                            size="sm"
                            variant="outline"
                            loadingText="Saving..."
                          >
                            {row.isTest ? "Mark live" : "Mark test"}
                          </FormSubmitLoadingButton>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <PaginationLinks
            currentPage={succeededPage}
            hasMore={succeeded.hasMore}
            buildHref={(p) => buildDonationsHref(pageState, { succeededPage: p })}
          />
        </CardContent>
      </Card>
    </div>
  )
}

function RefundStatusPill({
  refundStatus,
  receiptStatus,
}: {
  refundStatus: "partial" | "full" | null
  receiptStatus: string | null
}) {
  if (refundStatus === "full") {
    return (
      <span className="inline-flex items-center rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-700 dark:bg-rose-950 dark:text-rose-300">
        Refunded
      </span>
    )
  }
  if (refundStatus === "partial") {
    return (
      <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300">
        Partially refunded
      </span>
    )
  }
  // No refund — fall back to receipt status to keep the existing signal.
  if (receiptStatus === "failed") {
    return (
      <span className="inline-flex items-center rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
        Receipt failed
      </span>
    )
  }
  return (
    <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
      Succeeded
    </span>
  )
}

function PaginationLinks({
  currentPage,
  hasMore,
  buildHref,
}: {
  currentPage: number
  hasMore: boolean
  buildHref: (page: number) => string
}) {
  if (currentPage === 1 && !hasMore) return null
  return (
    <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
      <span>Page {currentPage}</span>
      <div className="flex gap-2">
        {currentPage > 1 ? (
          <NavigationLoadingButton
            size="sm"
            variant="outline"
            href={buildHref(currentPage - 1)}
            loadingText="Loading..."
          >
            Previous
          </NavigationLoadingButton>
        ) : null}
        {hasMore ? (
          <NavigationLoadingButton
            size="sm"
            variant="outline"
            href={buildHref(currentPage + 1)}
            loadingText="Loading..."
          >
            Load more
          </NavigationLoadingButton>
        ) : null}
      </div>
    </div>
  )
}
