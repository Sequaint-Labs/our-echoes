"use client"

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { cn } from "@/lib/utils"

type EditorialRevealProps = {
  children: ReactNode
  className?: string
  variant?: "rise" | "unveil" | "rule"
  delayMs?: number
  as?: "div" | "section" | "article" | "header"
}

export function EditorialReveal({
  children,
  className,
  variant = "rise",
  delayMs = 0,
  as = "div",
}: EditorialRevealProps) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [revealed, setRevealed] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return

    const prefersMotion = window.matchMedia("(prefers-reduced-motion: no-preference)").matches
    if (!prefersMotion || typeof IntersectionObserver === "undefined") {
      setRevealed(true)
      return
    }

    document.documentElement.classList.add("oe-reveal-ready")

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setRevealed(true)
            observer.unobserve(entry.target)
          }
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" },
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const Tag = as
  const style = delayMs > 0 ? ({ "--oe-delay": `${delayMs}ms` } as CSSProperties) : undefined

  return (
    <Tag
      ref={ref}
      data-variant={variant}
      style={style}
      className={cn("oe-reveal", revealed && "is-revealed", className)}
    >
      {children}
    </Tag>
  )
}
