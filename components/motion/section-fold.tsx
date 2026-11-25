"use client"

import { useEffect, useRef, type ReactNode } from "react"
import { cn } from "@/lib/utils"

type SectionFoldProps = {
  children: ReactNode
  className?: string
  outerClassName?: string
}

/**
 * Wraps a homepage chapter in a 3D perspective stage so its top edge peeks
 * subtly blurred and tilted below the fold, unfolding flat as the visitor scrolls.
 * Uses native CSS Scroll-Driven Animations (`view(block)`) where supported, with an
 * IntersectionObserver + rAF fallback for older browsers.
 */
export function SectionFold({
  children,
  className,
  outerClassName,
}: SectionFoldProps) {
  const stageRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const el = stageRef.current
    if (!el) return

    const prefersMotion = window.matchMedia(
      "(prefers-reduced-motion: no-preference)",
    ).matches
    if (!prefersMotion) return

    const supportsViewTimeline = Boolean(
      window.CSS?.supports?.("(animation-timeline: view()) and (animation-range: entry)"),
    )
    if (supportsViewTimeline) return

    let rafId = 0

    const applyProgress = () => {
      rafId = 0
      const target = stageRef.current
      if (!target) return

      const vh = window.innerHeight || 800
      const rect = target.getBoundingClientRect()
      const startY = vh
      const endY = vh * 0.45
      const raw = (startY - rect.top) / Math.max(1, startY - endY)
      const progress = Math.max(0, Math.min(1, raw))
      const eased = 1 - Math.pow(1 - progress, 2)

      if (eased >= 0.99) {
        target.style.opacity = "1"
        target.style.transform = "rotateX(0deg) translate3d(0, 0, 0) scale(1)"
        target.style.filter = "none"
        return
      }

      const isMobile = window.innerWidth < 640
      const maxAngle = isMobile ? 10 : 16
      const maxLift = isMobile ? 10 : 14
      const minScale = isMobile ? 0.972 : 0.955
      const maxBlur = isMobile ? 2 : 3.5

      const opacity = (isMobile ? 0.66 : 0.6) + (1 - (isMobile ? 0.66 : 0.6)) * eased
      const angle = maxAngle * (1 - eased)
      const lift = maxLift * (1 - eased)
      const scale = minScale + (1 - minScale) * eased
      const blur = maxBlur * (1 - eased)

      target.style.opacity = opacity.toFixed(3)
      target.style.transform = `rotateX(${angle.toFixed(2)}deg) translate3d(0, ${lift.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`
      target.style.filter = blur < 0.2 ? "none" : `blur(${blur.toFixed(2)}px)`
    }

    const schedule = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(applyProgress)
      }
    }

    applyProgress()

    const observer = new IntersectionObserver(
      () => schedule(),
      { threshold: Array.from({ length: 26 }, (_, i) => i / 25) },
    )
    observer.observe(el)
    window.addEventListener("scroll", schedule, { passive: true })
    window.addEventListener("resize", schedule, { passive: true })

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      observer.disconnect()
      window.removeEventListener("scroll", schedule)
      window.removeEventListener("resize", schedule)
    }
  }, [])

  return (
    <div className={cn("oe-fold-perspective", outerClassName)}>
      <div ref={stageRef} className={cn("oe-fold-stage", className)}>
        {children}
      </div>
    </div>
  )
}
