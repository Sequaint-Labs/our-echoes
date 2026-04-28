"use client"

import type React from "react"
import { useRouter } from "next/navigation"
import { useTransition } from "react"
import { type VariantProps } from "class-variance-authority"
import { LoadingButton } from "@/components/loading/loading-button"
import { buttonVariants } from "@/components/ui/button"

type NavigationLoadingButtonProps = Omit<React.ComponentProps<"button">, "children" | "onClick"> &
  VariantProps<typeof buttonVariants> & {
    href: string
    loadingText?: string
    children: React.ReactNode
  }

export function NavigationLoadingButton({
  href,
  loadingText = "Loading...",
  children,
  ...props
}: NavigationLoadingButtonProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  return (
    <LoadingButton
      {...props}
      loading={isPending}
      loadingText={loadingText}
      onClick={() => {
        startTransition(() => {
          router.push(href)
        })
      }}
    >
      {children}
    </LoadingButton>
  )
}
