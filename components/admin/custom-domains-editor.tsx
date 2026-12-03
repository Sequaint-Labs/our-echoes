"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Plus,
  RefreshCw,
  Star,
  Trash2,
} from "lucide-react"
import {
  addCustomDomainAction,
  removeCustomDomainAction,
  setPrimaryCustomDomainAction,
  verifyCustomDomainAction,
} from "@/app/admin/site-settings/domain-actions"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { computeDnsInstructions } from "@/lib/domains/custom-domains-shared.mjs"
import type { DnsInstructionRecord, SiteDomainRecord } from "@/lib/domains/resolve-custom-domain"
import { cn } from "@/lib/utils"

type CustomDomainsEditorProps = {
  siteId: string
  siteSlug: string
  initialDomains: SiteDomainRecord[]
}

const STATUS_META: Record<
  SiteDomainRecord["status"],
  { label: string; className: string }
> = {
  pending_dns: {
    label: "Pending DNS",
    className: "border-amber-200 bg-amber-50 text-amber-900",
  },
  verifying: {
    label: "Verifying",
    className: "border-sky-200 bg-sky-50 text-sky-900",
  },
  active: {
    label: "Live",
    className: "border-emerald-200 bg-emerald-50 text-emerald-900",
  },
  error: {
    label: "Attention needed",
    className: "border-red-200 bg-red-50 text-red-900",
  },
}

function getRecordsForDisplay(domain: SiteDomainRecord): DnsInstructionRecord[] {
  if (Array.isArray(domain.verification_records) && domain.verification_records.length > 0) {
    return domain.verification_records
  }
  return computeDnsInstructions({
    hostname: domain.hostname,
    verificationToken: domain.verification_token,
  }) as DnsInstructionRecord[]
}

export function CustomDomainsEditor({
  siteId,
  siteSlug,
  initialDomains,
}: CustomDomainsEditorProps) {
  const router = useRouter()
  const [domains, setDomains] = useState<SiteDomainRecord[]>(initialDomains)
  const [hostnameInput, setHostnameInput] = useState("")
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const copyValue = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      toast.success(`Copied ${label}`)
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev))
      }, 1800)
    } catch {
      toast.error("Could not copy to clipboard.")
    }
  }

  const handleAddDomain = (event: React.FormEvent) => {
    event.preventDefault()
    const raw = hostnameInput.trim()
    if (!raw) {
      toast.error("Enter a domain name first.")
      return
    }

    setBusyKey("add")
    startTransition(async () => {
      const res = await addCustomDomainAction({
        siteId,
        hostname: raw,
      })
      setBusyKey(null)
      if (!res.ok) {
        toast.error(res.error)
        return
      }
      setDomains((prev) => [...prev, res.domain])
      setHostnameInput("")
      toast.success(`Added ${res.domain.hostname}. Configure the DNS records shown to go live.`)
      router.refresh()
    })
  }

  const handleVerify = (domainId: string) => {
    setBusyKey(`verify:${domainId}`)
    startTransition(async () => {
      const res = await verifyCustomDomainAction({ siteId, domainId })
      setBusyKey(null)
      if (!res.ok) {
        toast.error(res.error)
        return
      }
      setDomains((prev) => prev.map((d) => (d.id === domainId ? res.domain : d)))
      if (res.domain.status === "active") {
        toast.success(`${res.domain.hostname} is verified and live!`)
      } else if (res.domain.status === "verifying") {
        toast.info(`${res.domain.hostname} ownership verified — waiting for DNS routing propagation.`)
      } else {
        toast.info(
          res.domain.error_message
            || `DNS records for ${res.domain.hostname} are not yet visible. Try again shortly.`,
        )
      }
      router.refresh()
    })
  }

  const handleTogglePrimary = (domain: SiteDomainRecord) => {
    const nextPrimary = !domain.is_primary
    setBusyKey(`primary:${domain.id}`)
    startTransition(async () => {
      const res = await setPrimaryCustomDomainAction({
        siteId,
        domainId: domain.id,
        isPrimary: nextPrimary,
      })
      setBusyKey(null)
      if (!res.ok) {
        toast.error(res.error)
        return
      }
      setDomains((prev) =>
        prev.map((d) => {
          if (d.id === domain.id) return res.domain
          if (nextPrimary) return { ...d, is_primary: false }
          return d
        }),
      )
      toast.success(
        nextPrimary
          ? `${domain.hostname} is now the primary domain. Visitors on ${siteSlug}.OurEchoes.org will redirect automatically.`
          : `${domain.hostname} is no longer set as the primary redirect domain.`,
      )
      router.refresh()
    })
  }

  const handleRemove = (domain: SiteDomainRecord) => {
    setBusyKey(`remove:${domain.id}`)
    startTransition(async () => {
      const res = await removeCustomDomainAction({
        siteId,
        domainId: domain.id,
      })
      setBusyKey(null)
      setConfirmRemoveId(null)
      if (!res.ok) {
        toast.error(res.error)
        return
      }
      setDomains((prev) => prev.filter((d) => d.id !== domain.id))
      toast.success(`Removed ${domain.hostname}.`)
      router.refresh()
    })
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Globe className="h-5 w-5 text-primary" />
          <CardTitle>Custom Domains</CardTitle>
        </div>
        <CardDescription>
          Connect your own domain or subdomain (for example{" "}
          <span className="font-mono text-xs">memories.familyname.com</span>) alongside{" "}
          <span className="font-mono text-xs">{siteSlug}.OurEchoes.org</span>.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <form onSubmit={handleAddDomain} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="customDomainInput">Domain or subdomain</Label>
            <Input
              id="customDomainInput"
              value={hostnameInput}
              onChange={(e) => setHostnameInput(e.target.value)}
              placeholder="memories.example.com"
              autoComplete="off"
              spellCheck={false}
              disabled={isPending}
            />
          </div>
          <Button type="submit" disabled={isPending || !hostnameInput.trim()}>
            {busyKey === "add" ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Plus className="mr-2 h-4 w-4" />
            )}
            Add domain
          </Button>
        </form>

        {domains.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border/80 bg-muted/20 p-5 text-sm text-muted-foreground">
            No custom domains connected yet. Your memorial is currently served at{" "}
            <span className="font-mono font-medium text-foreground">{siteSlug}.OurEchoes.org</span>.
          </div>
        ) : (
          <div className="space-y-4">
            {domains.map((domain) => {
              const statusMeta = STATUS_META[domain.status] ?? STATUS_META.pending_dns
              const records = getRecordsForDisplay(domain)
              const isVerifyingThis = busyKey === `verify:${domain.id}`
              const isTogglingPrimary = busyKey === `primary:${domain.id}`
              const isRemovingThis = busyKey === `remove:${domain.id}`

              return (
                <div
                  key={domain.id}
                  className="space-y-4 rounded-lg border border-border bg-card p-4 shadow-xs"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-foreground">
                        {domain.hostname}
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
                          statusMeta.className,
                        )}
                      >
                        {statusMeta.label}
                      </span>
                      {domain.is_primary ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                          <Star className="h-3 w-3 fill-current" />
                          Primary domain
                        </span>
                      ) : null}
                      {domain.status === "active" ? (
                        <a
                          href={`https://${domain.hostname}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary"
                        >
                          Visit
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleVerify(domain.id)}
                        disabled={isPending}
                      >
                        <RefreshCw
                          className={cn("mr-1.5 h-3.5 w-3.5", isVerifyingThis && "animate-spin")}
                        />
                        Verify DNS
                      </Button>

                      <Button
                        type="button"
                        variant={domain.is_primary ? "secondary" : "outline"}
                        size="sm"
                        onClick={() => handleTogglePrimary(domain)}
                        disabled={isPending || (!domain.is_primary && domain.status !== "active")}
                        title={
                          !domain.is_primary && domain.status !== "active"
                            ? "Verify DNS so the domain is Live before making it primary."
                            : undefined
                        }
                      >
                        {isTogglingPrimary ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Star
                            className={cn(
                              "mr-1.5 h-3.5 w-3.5",
                              domain.is_primary && "fill-current",
                            )}
                          />
                        )}
                        {domain.is_primary ? "Unset primary" : "Primary domain"}
                      </Button>

                      {confirmRemoveId === domain.id ? (
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={() => handleRemove(domain)}
                            disabled={isPending}
                          >
                            {isRemovingThis ? (
                              <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                            ) : null}
                            Confirm remove
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirmRemoveId(null)}
                            disabled={isPending}
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-muted-foreground hover:text-destructive"
                          onClick={() => setConfirmRemoveId(domain.id)}
                          disabled={isPending}
                        >
                          <Trash2 className="h-4 w-4" />
                          <span className="sr-only">Remove {domain.hostname}</span>
                        </Button>
                      )}
                    </div>
                  </div>

                  {domain.error_message ? (
                    <div className="flex items-start gap-2 rounded-md border border-amber-200/80 bg-amber-50/70 p-3 text-xs text-amber-950">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                      <span>{domain.error_message}</span>
                    </div>
                  ) : null}

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">
                      {domain.status === "active"
                        ? "Required DNS records (keep these in place at your domain registrar):"
                        : "Add the following DNS records at your domain registrar, then click Verify DNS:"}
                    </p>
                    <div className="overflow-x-auto rounded-md border border-border/80 bg-muted/30">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-border/70 text-muted-foreground">
                            <th className="px-3 py-2 font-medium">Type</th>
                            <th className="px-3 py-2 font-medium">Name / Host</th>
                            <th className="px-3 py-2 font-medium">Value / Target</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60 font-mono">
                          {records.map((rec, idx) => {
                            const typeKey = `${domain.id}:${idx}:type`
                            const nameKey = `${domain.id}:${idx}:name`
                            const valKey = `${domain.id}:${idx}:value`
                            return (
                              <tr key={`${rec.type}-${rec.fqdn}-${idx}`}>
                                <td className="px-3 py-2 whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => copyValue(typeKey, rec.type, "record type")}
                                    className="inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 hover:bg-background"
                                  >
                                    <span className="font-semibold text-foreground">{rec.type}</span>
                                    {copiedKey === typeKey ? (
                                      <Check className="h-3 w-3 text-emerald-600" />
                                    ) : (
                                      <Copy className="h-3 w-3 text-muted-foreground" />
                                    )}
                                  </button>
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => copyValue(nameKey, rec.name, "record host")}
                                    className="inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 hover:bg-background"
                                  >
                                    <span>{rec.name}</span>
                                    {copiedKey === nameKey ? (
                                      <Check className="h-3 w-3 text-emerald-600" />
                                    ) : (
                                      <Copy className="h-3 w-3 text-muted-foreground" />
                                    )}
                                  </button>
                                </td>
                                <td className="px-3 py-2">
                                  <button
                                    type="button"
                                    onClick={() => copyValue(valKey, rec.value, "record value")}
                                    className="inline-flex max-w-full items-center gap-1.5 rounded px-1.5 py-0.5 text-left hover:bg-background"
                                  >
                                    <span className="break-all">{rec.value}</span>
                                    {copiedKey === valKey ? (
                                      <Check className="h-3 w-3 shrink-0 text-emerald-600" />
                                    ) : (
                                      <Copy className="h-3 w-3 shrink-0 text-muted-foreground" />
                                    )}
                                  </button>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
