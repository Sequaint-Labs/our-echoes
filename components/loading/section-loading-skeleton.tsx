"use client"

import { EchoesMark } from "@/components/branding/echoes-mark"
import { cn } from "@/lib/utils"

type SectionLoadingSkeletonProps = {
  lines?: number
  className?: string
}

export function SectionLoadingSkeleton({ lines = 5, className }: SectionLoadingSkeletonProps) {
  return (
    <div
      className={cn(
        "rounded-lg border border-border/70 bg-card p-4",
        "motion-safe:animate-pulse motion-reduce:animate-none",
        className,
      )}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="mb-4 flex items-center gap-2 text-primary/80">
        <EchoesMark plain size={16} className="motion-safe:animate-pulse motion-reduce:animate-none" />
        <span className="text-xs text-muted-foreground">Loading section...</span>
      </div>
      <div className="space-y-3">
        {Array.from({ length: lines }).map((_, index) => (
          <div
            key={index}
            className="h-4 rounded bg-primary/10"
            style={{ width: `${Math.max(45, 100 - index * 8)}%` }}
          />
        ))}
      </div>
    </div>
  )
}
