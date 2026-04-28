"use client"

import * as React from "react"
import { type VariantProps } from "class-variance-authority"
import { EchoesSpinner } from "@/components/loading/echoes-spinner"
import { Button, buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type LoadingButtonProps = Omit<React.ComponentProps<"button">, "children"> &
  VariantProps<typeof buttonVariants> & {
    loading?: boolean
    loadingText?: string
    spinnerSize?: "sm" | "md" | "lg"
    children: React.ReactNode
  }

export function LoadingButton({
  loading = false,
  loadingText,
  spinnerSize = "sm",
  disabled,
  className,
  children,
  ...props
}: LoadingButtonProps) {
  const label = loading && loadingText ? loadingText : children
  return (
    <Button
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn("gap-2", className)}
    >
      {loading ? <EchoesSpinner size={spinnerSize} className="text-current" /> : null}
      <span>{label}</span>
    </Button>
  )
}
