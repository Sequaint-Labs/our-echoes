export const SITES_PAGE_SIZE = 25

const DEFAULT_STATE = {
  query: "",
  status: "all",
  page: 1,
}

const ALLOWED_STATUS = new Set(["all", "active", "suspended", "deleted", "unpublished"])

function first(value) {
  return Array.isArray(value) ? value[0] : value
}

function parsePage(value) {
  const raw = first(value)
  const parsed = raw ? Number.parseInt(raw, 10) : 1
  if (!Number.isFinite(parsed) || parsed < 1) return 1
  return Math.min(parsed, 1000)
}

function parseStatus(value) {
  const raw = first(value)
  if (typeof raw === "string" && ALLOWED_STATUS.has(raw)) return raw
  return DEFAULT_STATE.status
}

function parseQuery(value) {
  const raw = first(value)
  if (typeof raw !== "string") return DEFAULT_STATE.query
  return raw.trim()
}

export async function resolveSitesSearchParams(searchParams) {
  if (!searchParams) return {}
  return await searchParams
}

export function parseSitesPageState(rawParams) {
  const params = rawParams ?? {}
  return {
    query: parseQuery(params.q),
    status: parseStatus(params.status),
    page: parsePage(params.page),
  }
}

export function buildSitesHref(state, patch = {}, resetKeys = []) {
  const next = { ...DEFAULT_STATE, ...state, ...patch }
  for (const key of resetKeys) {
    next[key] = DEFAULT_STATE[key]
  }

  const params = new URLSearchParams()
  if (next.query) params.set("q", next.query)
  if (next.status !== DEFAULT_STATE.status) params.set("status", next.status)
  if (next.page > 1) params.set("page", String(next.page))

  const search = params.toString()
  if (!search) return "/platform-admin/sites"
  return `/platform-admin/sites?${search}`
}
