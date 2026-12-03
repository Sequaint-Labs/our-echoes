// Client-safe pure ESM custom-domain validation and DNS instruction helpers.
// Zero `node:*` imports so client components can import safely.

export const VERCEL_CNAME_TARGET = "cname.vercel-dns.com"
export const VERCEL_APEX_A_TARGET = "76.76.21.21"

const LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
const TLD_PATTERN = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/
const IPV4_LITERAL_PATTERN = /^(?:\d{1,3}\.){3}\d{1,3}$/

const MULTI_PART_PUBLIC_SUFFIXES = new Set([
  "co.uk",
  "org.uk",
  "ac.uk",
  "gov.uk",
  "co.za",
  "org.za",
  "net.za",
  "com.au",
  "net.au",
  "org.au",
  "co.nz",
  "org.nz",
  "com.br",
  "co.jp",
  "co.in",
  "com.sg",
  "com.mx",
  "co.il",
  "co.ke",
])

const ERROR_MESSAGES = {
  not_authenticated: "You must be signed in.",
  forbidden: "You do not have permission to manage custom domains for this memorial.",
  invalid_site: "A target site id is required.",
  invalid_domain_id: "A domain id is required.",
  site_not_found: "Target memorial site was not found.",
  domain_not_found: "Custom domain was not found on this memorial.",
  empty_hostname: "Please enter a domain name (for example memories.example.com).",
  invalid_hostname: "Enter a valid domain name without paths or spaces.",
  ip_literal: "IP addresses cannot be used as custom domains.",
  platform_domain: "OurEchoes.org subdomains are managed automatically and cannot be added as custom domains.",
  reserved_domain: "Localhost and Vercel preview domains cannot be used as custom domains.",
  single_label: "Enter a full domain name including its extension (for example example.com).",
  domain_taken_other_site: "That domain is already connected to another memorial.",
  domain_already_added: "That domain is already configured on this memorial.",
  primary_requires_active: "Only a live (verified) custom domain can be set as the primary domain.",
  service_unavailable: "Server is missing Supabase service role credentials.",
  vercel_error: "Failed to communicate with domain provider.",
  supabase_error: "Failed to update custom domain.",
}

export function customDomainErrorMessage(code, detail) {
  if ((code === "supabase_error" || code === "vercel_error") && detail) {
    return `${ERROR_MESSAGES[code]} ${detail}`
  }
  return ERROR_MESSAGES[code] ?? "Failed to update custom domain."
}

export function splitApexAndSubdomain(hostname) {
  const labels = String(hostname).split(".").filter(Boolean)
  if (labels.length < 2) {
    return { apexDomain: hostname, subdomainLabel: null, isApex: true }
  }
  const lastTwo = `${labels[labels.length - 2]}.${labels[labels.length - 1]}`
  const suffixLabelCount = MULTI_PART_PUBLIC_SUFFIXES.has(lastTwo) && labels.length >= 3 ? 2 : 1
  const apexLabelCount = suffixLabelCount + 1
  if (labels.length <= apexLabelCount) {
    return { apexDomain: hostname, subdomainLabel: null, isApex: true }
  }
  const apexDomain = labels.slice(labels.length - apexLabelCount).join(".")
  const subdomainLabel = labels.slice(0, labels.length - apexLabelCount).join(".")
  return { apexDomain, subdomainLabel, isApex: false }
}

/**
 * @param {unknown} raw
 * @returns {{ ok: true, hostname: string, apexDomain: string, subdomainLabel: string | null, isApex: boolean } | { ok: false, code: string, error: string }}
 */
export function normalizeCustomHostname(raw) {
  if (typeof raw !== "string") {
    return { ok: false, code: "empty_hostname", error: customDomainErrorMessage("empty_hostname") }
  }

  let candidate = raw.trim()
  if (!candidate) {
    return { ok: false, code: "empty_hostname", error: customDomainErrorMessage("empty_hostname") }
  }

  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) {
    if (!/^https?:\/\//i.test(candidate)) {
      return { ok: false, code: "invalid_hostname", error: customDomainErrorMessage("invalid_hostname") }
    }
    candidate = candidate.replace(/^https?:\/\//i, "")
  }

  if (candidate.endsWith("/")) {
    candidate = candidate.slice(0, -1)
  }

  if (/[/?#\s@]/.test(candidate)) {
    return { ok: false, code: "invalid_hostname", error: customDomainErrorMessage("invalid_hostname") }
  }

  if (candidate.startsWith("[") || candidate.includes("]") || (candidate.match(/:/g) ?? []).length > 1) {
    return { ok: false, code: "ip_literal", error: customDomainErrorMessage("ip_literal") }
  }

  const colonIdx = candidate.indexOf(":")
  if (colonIdx !== -1) {
    const portPart = candidate.slice(colonIdx + 1)
    if (!/^\d{1,5}$/.test(portPart)) {
      return { ok: false, code: "invalid_hostname", error: customDomainErrorMessage("invalid_hostname") }
    }
    candidate = candidate.slice(0, colonIdx)
  }

  if (candidate.endsWith(".") && !candidate.endsWith("..")) {
    candidate = candidate.slice(0, -1)
  }

  const hostname = candidate.toLowerCase()
  if (!hostname) {
    return { ok: false, code: "empty_hostname", error: customDomainErrorMessage("empty_hostname") }
  }

  if (IPV4_LITERAL_PATTERN.test(hostname)) {
    return { ok: false, code: "ip_literal", error: customDomainErrorMessage("ip_literal") }
  }

  if (
    hostname === "localhost"
    || hostname.endsWith(".localhost")
    || hostname.endsWith(".local")
    || hostname === "vercel.app"
    || hostname.endsWith(".vercel.app")
  ) {
    return { ok: false, code: "reserved_domain", error: customDomainErrorMessage("reserved_domain") }
  }

  if (
    hostname === "ourechoes.org"
    || hostname.endsWith(".ourechoes.org")
    || hostname === "ourechoes.com"
    || hostname.endsWith(".ourechoes.com")
  ) {
    return { ok: false, code: "platform_domain", error: customDomainErrorMessage("platform_domain") }
  }

  if (!hostname.includes(".")) {
    return { ok: false, code: "single_label", error: customDomainErrorMessage("single_label") }
  }

  if (hostname.length < 4 || hostname.length > 253) {
    return { ok: false, code: "invalid_hostname", error: customDomainErrorMessage("invalid_hostname") }
  }

  const labels = hostname.split(".")
  if (labels.some((label) => !label || !LABEL_PATTERN.test(label))) {
    return { ok: false, code: "invalid_hostname", error: customDomainErrorMessage("invalid_hostname") }
  }

  const tld = labels[labels.length - 1]
  if (!TLD_PATTERN.test(tld)) {
    const code = /^\d+$/.test(tld) ? "ip_literal" : "invalid_hostname"
    return { ok: false, code, error: customDomainErrorMessage(code) }
  }

  const { apexDomain, subdomainLabel, isApex } = splitApexAndSubdomain(hostname)
  return {
    ok: true,
    hostname,
    apexDomain,
    subdomainLabel,
    isApex,
  }
}

function relativeDnsRecordName(fqdn, apexDomain) {
  const normalizedFqdn = String(fqdn || "").trim().toLowerCase().replace(/\.$/, "")
  const normalizedApex = String(apexDomain || "").trim().toLowerCase().replace(/\.$/, "")
  if (!normalizedFqdn || normalizedFqdn === normalizedApex) return "@"
  const suffix = `.${normalizedApex}`
  if (normalizedFqdn.endsWith(suffix)) {
    return normalizedFqdn.slice(0, -suffix.length)
  }
  return normalizedFqdn
}

export function computeDnsInstructions({
  hostname,
  verificationToken,
  vercelVerificationRecords = [],
}) {
  const { apexDomain, subdomainLabel, isApex } = splitApexAndSubdomain(hostname)
  const records = []

  if (isApex) {
    records.push({
      type: "A",
      name: "@",
      fqdn: hostname,
      value: VERCEL_APEX_A_TARGET,
      purpose: "routing",
    })
  } else {
    records.push({
      type: "CNAME",
      name: subdomainLabel ?? hostname,
      fqdn: hostname,
      value: VERCEL_CNAME_TARGET,
      purpose: "routing",
    })
  }

  const seen = new Set(records.map((r) => `${r.type}|${r.fqdn}|${r.value}`))
  for (const ch of Array.isArray(vercelVerificationRecords) ? vercelVerificationRecords : []) {
    const type = String(ch?.type || "TXT").trim().toUpperCase()
    const fqdn = String(ch?.domain || `_ourechoes-challenge.${apexDomain}`)
      .trim()
      .toLowerCase()
      .replace(/\.$/, "")
    const value = String(ch?.value || verificationToken || "").trim()
    if (!value) continue
    const dedupeKey = `${type}|${fqdn}|${value}`
    if (seen.has(dedupeKey)) continue
    seen.add(dedupeKey)
    records.push({
      type,
      name: relativeDnsRecordName(fqdn, apexDomain),
      fqdn,
      value,
      purpose: "verification",
    })
  }

  return records
}
