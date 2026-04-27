const DEFAULT_STATE = {
  range: "30d",
  showTests: false,
  pvPage: 1,
  startedPage: 1,
  succeededPage: 1,
  pvFilter: "all",
  startedStatus: "all",
  succeededStatus: "all",
}

const ALLOWED_RANGES = new Set(["7d", "30d", "90d", "all"])
const ALLOWED_STAGE1_FILTERS = new Set(["all", "authenticated", "anonymous"])
const ALLOWED_STAGE2_STATUS = new Set([
  "all",
  "requires_payment_method",
  "requires_confirmation",
  "requires_action",
  "processing",
  "requires_capture",
  "canceled",
  "succeeded",
])
const ALLOWED_STAGE3_STATUS = new Set(["all", "succeeded", "receipt_failed", "refunded"])

function first(value) {
  return Array.isArray(value) ? value[0] : value
}

function parseBool(value) {
  const v = first(value)
  return v === "1" || v === "true"
}

function parsePage(value) {
  const raw = first(value)
  const parsed = raw ? Number.parseInt(raw, 10) : 1
  if (!Number.isFinite(parsed) || parsed < 1) return 1
  return Math.min(parsed, 1000)
}

function parseEnum(value, allowed, fallback) {
  const v = first(value)
  if (typeof v === "string" && allowed.has(v)) return v
  return fallback
}

export function parseShowTestDonations(value) {
  return parseBool(value)
}

export async function resolveDonationsSearchParams(searchParams) {
  if (!searchParams) return {}
  return await searchParams
}

export function parseDonationsPageState(rawParams) {
  const params = rawParams ?? {}
  return {
    range: parseEnum(params.range, ALLOWED_RANGES, DEFAULT_STATE.range),
    showTests: parseBool(params.show_tests),
    pvPage: parsePage(params.pv_page),
    startedPage: parsePage(params.s_page),
    succeededPage: parsePage(params.ok_page),
    pvFilter: parseEnum(params.pv_filter, ALLOWED_STAGE1_FILTERS, DEFAULT_STATE.pvFilter),
    startedStatus: parseEnum(params.s_status, ALLOWED_STAGE2_STATUS, DEFAULT_STATE.startedStatus),
    succeededStatus: parseEnum(params.ok_status, ALLOWED_STAGE3_STATUS, DEFAULT_STATE.succeededStatus),
  }
}

export function buildDonationsHref(state, patch = {}, resetPages = []) {
  const next = { ...DEFAULT_STATE, ...state, ...patch }
  for (const pageKey of resetPages) {
    next[pageKey] = 1
  }
  const params = new URLSearchParams()
  params.set("range", next.range)
  if (next.showTests) params.set("show_tests", "1")
  if (next.pvPage > 1) params.set("pv_page", String(next.pvPage))
  if (next.startedPage > 1) params.set("s_page", String(next.startedPage))
  if (next.succeededPage > 1) params.set("ok_page", String(next.succeededPage))
  if (next.pvFilter !== DEFAULT_STATE.pvFilter) params.set("pv_filter", next.pvFilter)
  if (next.startedStatus !== DEFAULT_STATE.startedStatus) params.set("s_status", next.startedStatus)
  if (next.succeededStatus !== DEFAULT_STATE.succeededStatus) {
    params.set("ok_status", next.succeededStatus)
  }
  return `/platform-admin/donations?${params.toString()}`
}
