"use client"

import type React from "react"
import { useFormStatus } from "react-dom"
import { type VariantProps } from "class-variance-authority"
import { LoadingButton } from "@/components/loading/loading-button"
import { buttonVariants } from "@/components/ui/button"

type FormSubmitLoadingButtonProps = Omit<React.ComponentProps<"button">, "children"> &
  VariantProps<typeof buttonVariants> & {
    loadingText: string
    children: React.ReactNode
  }

export function FormSubmitLoadingButton({
  loadingText,
  children,
  disabled,
  ...props
}: FormSubmitLoadingButtonProps) {
  const { pending } = useFormStatus()
  return (
    <LoadingButton {...props} disabled={disabled || pending} loading={pending} loadingText={loadingText}>
      {children}
    </LoadingButton>
  )
}
