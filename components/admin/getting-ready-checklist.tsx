"use client"

import Link from "next/link"
import { CheckCircle2, Circle } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { SiteCompleteness } from "@/lib/site-health/completeness"

function hrefForStep(label: string, siteSlug: string): string {
  const lower = label.toLowerCase()
  const qs = siteSlug ? `?site=${encodeURIComponent(siteSlug)}` : ""
  if (lower.includes("photo") && lower.includes("gallery")) return `/contribute${qs}`
  if (lower.includes("message") || lower.includes("tribute")) return `/contribute${qs}`
  if (lower.includes("timeline")) return `/admin/timeline${qs}`
  if (lower.includes("palette") || lower.includes("color")) return `/admin/site-settings${qs}`
  if (lower.includes("publish")) return `/admin/site-setup${qs}#publish-status`
  return `/admin/site-setup${qs}`
}

export function GettingReadyChecklist({
  completeness,
  siteSlug,
  compact = false,
}: {
  completeness: SiteCompleteness
  siteSlug: string
  compact?: boolean
}) {
  const doneCount = completeness.steps.filter((s) => s.done).length
  const totalCount = completeness.steps.length

  return (
    <Card className="border-gold/30 bg-card shadow-2xs">
      <CardHeader className={compact ? "pb-3" : undefined}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="font-serif text-xl font-medium text-primary">
              Getting Ready to Share
            </CardTitle>
            <CardDescription>
              {completeness.score >= 100
                ? "Everything is set — this memorial is ready for family and friends."
                : `${doneCount} of ${totalCount} thoughtful touches completed (${completeness.score}%)`}
            </CardDescription>
          </div>
          <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-primary">
            {completeness.score}% ready
          </span>
        </div>
        <div
          className="mt-3 h-2 w-full overflow-hidden rounded-full bg-secondary"
          role="progressbar"
          aria-valuenow={completeness.score}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Memorial setup progress"
        >
          <div
            className="h-full rounded-full bg-primary transition-all duration-300"
            style={{ width: `${completeness.score}%` }}
          />
        </div>
      </CardHeader>
      <CardContent>
        <ul className={compact ? "grid gap-2 sm:grid-cols-2" : "space-y-2"}>
          {completeness.steps.map((step) => (
            <li key={step.label}>
              <Link
                href={hrefForStep(step.label, siteSlug)}
                className="flex items-center justify-between gap-2 rounded-lg border border-border/60 px-3 py-2 text-sm transition-colors hover:bg-secondary/45"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {step.done ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-muted-foreground/50" aria-hidden="true" />
                  )}
                  <span
                    className={
                      step.done ? "truncate text-muted-foreground line-through" : "truncate text-foreground"
                    }
                  >
                    {step.label}
                  </span>
                </span>
                {!step.done ? (
                  <span className="shrink-0 text-xs font-medium text-primary">Add &rarr;</span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
