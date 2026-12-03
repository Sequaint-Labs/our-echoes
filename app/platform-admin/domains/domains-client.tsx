"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  ExternalLink,
  Globe,
  Loader2,
  RefreshCw,
  Star,
  Trash2,
} from "lucide-react"
import {
  removeCustomDomainAction,
  verifyCustomDomainAction,
} from "@/app/admin/site-settings/domain-actions"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { PlatformSiteDomainRow } from "@/lib/domains/resolve-custom-domain"
import { cn } from "@/lib/utils"

const STATUS_STYLE: Record<
  PlatformSiteDomainRow["status"],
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
    label: "Error",
    className: "border-red-200 bg-red-50 text-red-900",
  },
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toISOString().replace("T", " ").slice(0, 16) + " UTC"
}

export function PlatformDomainsClient({
  initialDomains,
}: {
  initialDomains: PlatformSiteDomainRow[]
}) {
  const router = useRouter()
  const [domains, setDomains] = useState<PlatformSiteDomainRow[]>(initialDomains)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [removeTarget, setRemoveTarget] = useState<PlatformSiteDomainRow | null>(null)
  const [isPending, startTransition] = useTransition()

  const handleReverify = (domain: PlatformSiteDomainRow) => {
    setBusyKey(`verify:${domain.id}`)
    startTransition(async () => {
      const res = await verifyCustomDomainAction({
        siteId: domain.site_id,
        domainId: domain.id,
      })
      setBusyKey(null)
      if (!res.ok) {
        toast.error(res.error)
        return
      }
      setDomains((prev) =>
        prev.map((row) =>
          row.id === domain.id ? { ...row, ...res.domain } : row,
        ),
      )
      toast.success(
        res.domain.status === "active"
          ? `${domain.hostname} is live.`
          : `${domain.hostname} status: ${STATUS_STYLE[res.domain.status].label}.`,
      )
      router.refresh()
    })
  }

  const handleConfirmRemove = () => {
    if (!removeTarget) return
    const target = removeTarget
    setBusyKey(`remove:${target.id}`)
    startTransition(async () => {
      const res = await removeCustomDomainAction({
        siteId: target.site_id,
        domainId: target.id,
      })
      setBusyKey(null)
      setRemoveTarget(null)
      if (!res.ok) {
        toast.error(res.error)
        return
      }
      setDomains((prev) => prev.filter((row) => row.id !== target.id))
      toast.success(`Removed ${target.hostname}.`)
      router.refresh()
    })
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Globe className="h-5 w-5 text-primary" />
            Connected domains ({domains.length})
          </CardTitle>
          <CardDescription>
            Force DNS re-verification or detach a domain from a memorial site. Removing a domain
            also deletes it from the Vercel project and returns the memorial to its{" "}
            <span className="font-mono">.ourechoes.org</span> subdomain.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {domains.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No custom domains have been connected yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="py-2 pr-4">Hostname</th>
                    <th className="py-2 pr-4">Memorial</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">Verified</th>
                    <th className="py-2 pr-4">Last checked</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {domains.map((domain) => {
                    const statusMeta = STATUS_STYLE[domain.status] ?? STATUS_STYLE.pending_dns
                    const isVerifying = isPending && busyKey === `verify:${domain.id}`
                    const isRemoving = isPending && busyKey === `remove:${domain.id}`
                    return (
                      <tr key={domain.id} className="align-top">
                        <td className="py-3 pr-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-medium text-foreground">
                              {domain.hostname}
                            </span>
                            {domain.is_primary ? (
                              <Badge variant="secondary" className="gap-1 text-xs">
                                <Star className="h-3 w-3" />
                                Primary
                              </Badge>
                            ) : null}
                            {domain.status === "active" ? (
                              <a
                                href={`https://${domain.hostname}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-muted-foreground hover:text-primary"
                                aria-label={`Open ${domain.hostname}`}
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            ) : null}
                          </div>
                          {domain.error_message ? (
                            <p className="mt-1 text-xs text-destructive">{domain.error_message}</p>
                          ) : null}
                        </td>
                        <td className="py-3 pr-4">
                          <div className="font-medium text-foreground">
                            {domain.siteName || domain.siteSlug || domain.site_id}
                          </div>
                          {domain.siteSlug ? (
                            <div className="font-mono text-xs text-muted-foreground">
                              {domain.siteSlug}.ourechoes.org
                            </div>
                          ) : null}
                        </td>
                        <td className="py-3 pr-4">
                          <span
                            className={cn(
                              "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
                              statusMeta.className,
                            )}
                          >
                            {statusMeta.label}
                          </span>
                        </td>
                        <td className="py-3 pr-4 text-xs text-muted-foreground">
                          {formatTimestamp(domain.verified_at)}
                        </td>
                        <td className="py-3 pr-4 text-xs text-muted-foreground">
                          {formatTimestamp(domain.last_checked_at)}
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isPending}
                              onClick={() => handleReverify(domain)}
                            >
                              {isVerifying ? (
                                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                              )}
                              Re-verify
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              disabled={isPending}
                              onClick={() => setRemoveTarget(domain)}
                            >
                              {isRemoving ? (
                                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                              )}
                              Remove
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog
        open={removeTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRemoveTarget(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove custom domain?</AlertDialogTitle>
            <AlertDialogDescription>
              Detaches <span className="font-mono font-medium">{removeTarget?.hostname}</span> from{" "}
              {removeTarget?.siteSlug ? `${removeTarget.siteSlug}.ourechoes.org` : "this memorial"}{" "}
              and removes it from Vercel. Visitors can still reach the memorial on its{" "}
              <span className="font-mono">.ourechoes.org</span> subdomain.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmRemove} disabled={isPending}>
              Remove domain
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
