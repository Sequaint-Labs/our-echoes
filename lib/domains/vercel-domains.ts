import { splitApexAndSubdomain } from "./custom-domains-core.mjs"

const VERCEL_API_BASE = "https://api.vercel.com"

export type VercelVerificationChallenge = {
  type: string
  domain: string
  value: string
  reason?: string
}

export type AddProjectDomainResult =
  | {
      ok: true
      mode: "vercel" | "local_fallback"
      verified: boolean
      verification: VercelVerificationChallenge[]
    }
  | {
      ok: false
      error: string
    }

export type VerifyProjectDomainResult =
  | {
      ok: true
      mode: "vercel" | "local_fallback"
      verified: boolean
      verification: VercelVerificationChallenge[]
      errorMessage?: string | null
    }
  | {
      ok: false
      error: string
    }

export type GetDomainConfigResult =
  | {
      ok: true
      mode: "vercel" | "local_fallback"
      misconfigured: boolean
      configuredBy: string | null
      errorMessage?: string | null
    }
  | {
      ok: false
      error: string
    }

export type RemoveProjectDomainResult =
  | {
      ok: true
      mode: "vercel" | "local_fallback"
    }
  | {
      ok: false
      error: string
    }

export type VercelDomainsAdapter = {
  addProjectDomain(input: {
    hostname: string
    verificationToken: string
  }): Promise<AddProjectDomainResult>
  verifyProjectDomain(input: {
    hostname: string
    verificationToken?: string
  }): Promise<VerifyProjectDomainResult>
  getDomainConfig(input: { hostname: string }): Promise<GetDomainConfigResult>
  removeProjectDomain(input: { hostname: string }): Promise<RemoveProjectDomainResult>
}

type VercelEnvOptions = {
  authToken?: string
  projectId?: string
  teamId?: string
  fetchImpl?: typeof fetch
}

function buildLocalFallbackVerification(
  hostname: string,
  verificationToken?: string,
): VercelVerificationChallenge[] {
  const { apexDomain } = splitApexAndSubdomain(hostname)
  return [
    {
      type: "TXT",
      domain: `_ourechoes-challenge.${apexDomain}`,
      value: verificationToken || "oe-verify-local-preview",
      reason: "local_dev_fallback",
    },
  ]
}

function normalizeVerificationArray(raw: unknown): VercelVerificationChallenge[] {
  if (!Array.isArray(raw)) return []
  const out: VercelVerificationChallenge[] = []
  for (const item of raw) {
    if (!item || typeof item !== "object") continue
    const rec = item as Record<string, unknown>
    if (typeof rec.domain === "string" && typeof rec.value === "string") {
      out.push({
        type: typeof rec.type === "string" ? rec.type : "TXT",
        domain: rec.domain,
        value: rec.value,
        reason: typeof rec.reason === "string" ? rec.reason : undefined,
      })
    }
  }
  return out
}

function extractVercelError(payload: unknown, status: number): string {
  if (payload && typeof payload === "object") {
    const errObj = (payload as Record<string, unknown>).error
    if (errObj && typeof errObj === "object") {
      const msg = (errObj as Record<string, unknown>).message
      if (typeof msg === "string" && msg.trim()) return msg.trim()
    }
    const topMsg = (payload as Record<string, unknown>).message
    if (typeof topMsg === "string" && topMsg.trim()) return topMsg.trim()
  }
  return `Vercel API responded with HTTP ${status}.`
}

export function createVercelDomainsAdapter(options: VercelEnvOptions = {}): VercelDomainsAdapter {
  const getConfig = () => {
    const authToken = (options.authToken ?? process.env.VERCEL_AUTH_TOKEN ?? "").trim()
    const projectId = (options.projectId ?? process.env.VERCEL_PROJECT_ID ?? "").trim()
    const teamId = (options.teamId ?? process.env.VERCEL_TEAM_ID ?? "").trim()
    const fetchFn = options.fetchImpl ?? fetch
    const teamQuery = teamId ? `?teamId=${encodeURIComponent(teamId)}` : ""
    return {
      configured: Boolean(authToken && projectId),
      authToken,
      projectId,
      teamQuery,
      fetchFn,
    }
  }

  return {
    async addProjectDomain({ hostname, verificationToken }) {
      const cfg = getConfig()
      if (!cfg.configured) {
        return {
          ok: true,
          mode: "local_fallback",
          verified: false,
          verification: buildLocalFallbackVerification(hostname, verificationToken),
        }
      }

      try {
        const res = await cfg.fetchFn(
          `${VERCEL_API_BASE}/v10/projects/${encodeURIComponent(cfg.projectId)}/domains${cfg.teamQuery}`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${cfg.authToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ name: hostname }),
          },
        )
        const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null
        if (!res.ok) {
          return { ok: false, error: extractVercelError(payload, res.status) }
        }
        return {
          ok: true,
          mode: "vercel",
          verified: Boolean(payload?.verified),
          verification: normalizeVerificationArray(payload?.verification),
        }
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Network error contacting Vercel Domains API.",
        }
      }
    },

    async verifyProjectDomain({ hostname, verificationToken }) {
      const cfg = getConfig()
      if (!cfg.configured) {
        return {
          ok: true,
          mode: "local_fallback",
          verified: false,
          verification: buildLocalFallbackVerification(hostname, verificationToken),
          errorMessage:
            "VERCEL_AUTH_TOKEN is not configured in this environment; showing local preview DNS records.",
        }
      }

      try {
        const res = await cfg.fetchFn(
          `${VERCEL_API_BASE}/v9/projects/${encodeURIComponent(cfg.projectId)}/domains/${encodeURIComponent(hostname)}/verify${cfg.teamQuery}`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${cfg.authToken}`,
            },
          },
        )
        const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null
        if (!res.ok) {
          return { ok: false, error: extractVercelError(payload, res.status) }
        }
        return {
          ok: true,
          mode: "vercel",
          verified: Boolean(payload?.verified),
          verification: normalizeVerificationArray(payload?.verification),
          errorMessage: null,
        }
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Network error verifying domain on Vercel.",
        }
      }
    },

    async getDomainConfig({ hostname }) {
      const cfg = getConfig()
      if (!cfg.configured) {
        return {
          ok: true,
          mode: "local_fallback",
          misconfigured: true,
          configuredBy: null,
        }
      }

      try {
        const res = await cfg.fetchFn(
          `${VERCEL_API_BASE}/v6/domains/${encodeURIComponent(hostname)}/config${cfg.teamQuery}`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${cfg.authToken}`,
            },
          },
        )
        const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null
        if (!res.ok) {
          return { ok: false, error: extractVercelError(payload, res.status) }
        }
        return {
          ok: true,
          mode: "vercel",
          misconfigured: Boolean(payload?.misconfigured),
          configuredBy: typeof payload?.configuredBy === "string" ? payload.configuredBy : null,
        }
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Network error checking domain DNS config.",
        }
      }
    },

    async removeProjectDomain({ hostname }) {
      const cfg = getConfig()
      if (!cfg.configured) {
        return { ok: true, mode: "local_fallback" }
      }

      try {
        const res = await cfg.fetchFn(
          `${VERCEL_API_BASE}/v9/projects/${encodeURIComponent(cfg.projectId)}/domains/${encodeURIComponent(hostname)}${cfg.teamQuery}`,
          {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${cfg.authToken}`,
            },
          },
        )
        if (res.status === 404 || res.ok) {
          return { ok: true, mode: "vercel" }
        }
        const payload = await res.json().catch(() => null)
        return { ok: false, error: extractVercelError(payload, res.status) }
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Network error removing domain from Vercel.",
        }
      }
    },
  }
}
