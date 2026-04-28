"use client"

import { EchoesMark } from "@/components/branding/echoes-mark"
import { cn } from "@/lib/utils"

const SPINNER_SIZE = {
  sm: {
    shell: "h-5 w-5",
    icon: 14,
  },
  md: {
    shell: "h-6 w-6",
    icon: 18,
  },
  lg: {
    shell: "h-8 w-8",
    icon: 24,
  },
} as const

type EchoesSpinnerProps = {
  size?: keyof typeof SPINNER_SIZE
  className?: string
}

export function EchoesSpinner({ size = "md", className }: EchoesSpinnerProps) {
  const token = SPINNER_SIZE[size]
  return (
    <span
      className={cn("relative inline-flex items-center justify-center text-primary", token.shell, className)}
      role="status"
      aria-live="polite"
      aria-label="Loading"
    >
      <span
        className={cn(
          "absolute inset-0 rounded-full border border-primary/20",
          "motion-safe:animate-spin motion-reduce:animate-none",
        )}
        style={{ animationDuration: "1400ms" }}
        aria-hidden="true"
      />
      <EchoesMark
        plain
        size={token.icon}
        className="text-primary/80 motion-safe:animate-pulse motion-reduce:animate-none"
      />
      <span className="sr-only">Loading</span>
    </span>
  )
}
