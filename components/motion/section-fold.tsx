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
 * subtly blurred and tilted below the fold, lifting slightly as the visitor
 * begins scrolling and snapping cleanly flat once a critical viewport threshold
 * is crossed (with hysteresis to prevent boundary jitter).
 */
export function SectionFold({
  children,
  className,
  outerClassName,
}: SectionFoldProps) {
  const stageRef = useRef<HTMLDivElement | null>(null)
  const snappedRef = useRef(false)
  const restingBelowRef = useRef(false)

  useEffect(() => {
    const el = stageRef.current
    if (!el) return

    const prefersMotion = window.matchMedia(
      "(prefers-reduced-motion: no-preference)",
    ).matches
    if (!prefersMotion) return

    el.dataset.foldReady = "true"

    let rafId = 0
    let initRafId = 0

    const setPeekVars = (
      target: HTMLDivElement,
      isMobile: boolean,
      pre: number,
    ) => {
      const maxAngle = isMobile ? 34 : 42
      const maxLift = isMobile ? 28 : 44
      const maxZ = isMobile ? -95 : -150
      const minScale = isMobile ? 0.94 : 0.92
      const maxBlur = isMobile ? 2.4 : 3.8
      const minOpacity = isMobile ? 0.6 : 0.54

      const angle = maxAngle * (1 - pre)
      const lift = maxLift * (1 - pre)
      const z = maxZ * (1 - pre)
      const scale = minScale + (1 - minScale) * pre
      const blur = maxBlur * (1 - pre)
      const opacity = minOpacity + (1 - minOpacity) * pre

      target.style.setProperty("--oe-fold-rx", `${angle.toFixed(2)}deg`)
      target.style.setProperty("--oe-fold-y", `${lift.toFixed(1)}px`)
      target.style.setProperty("--oe-fold-z", `${z.toFixed(1)}px`)
      target.style.setProperty("--oe-fold-scale", scale.toFixed(4))
      target.style.setProperty(
        "--oe-fold-blur",
        blur < 0.2 ? "0px" : `${blur.toFixed(2)}px`,
      )
      target.style.setProperty("--oe-fold-opacity", opacity.toFixed(3))
    }

    const updateState = (isInitial = false) => {
      rafId = 0
      const target = stageRef.current
      if (!target) return

      const vh = window.innerHeight || 800
      const isMobile = window.innerWidth < 640
      const snapInY = vh * (isMobile ? 0.78 : 0.74)
      const releaseY = vh * (isMobile ? 0.9 : 0.88)
      const rect = target.getBoundingClientRect()
      const atDocBottom =
        vh + window.scrollY >= document.documentElement.scrollHeight - 48

      if (isInitial && (rect.top <= snapInY || atDocBottom)) {
        snappedRef.current = true
        restingBelowRef.current = false
        target.dataset.snapImmediate = "true"
        target.dataset.snapped = "true"
        initRafId = window.requestAnimationFrame(() => {
          initRafId = 0
          if (stageRef.current) {
            delete stageRef.current.dataset.snapImmediate
          }
        })
        return
      }

      if (snappedRef.current) {
        if (rect.top < releaseY || atDocBottom) {
          return
        }
        snappedRef.current = false
        restingBelowRef.current = false
        target.dataset.snapped = "false"
      }

      if (rect.top <= snapInY || atDocBottom) {
        snappedRef.current = true
        restingBelowRef.current = false
        target.dataset.snapped = "true"
        return
      }

      if (rect.top >= vh + 32) {
        if (!restingBelowRef.current) {
          restingBelowRef.current = true
          target.dataset.snapped = "false"
          setPeekVars(target, isMobile, 0)
        }
        return
      }

      restingBelowRef.current = false
      target.dataset.snapped = "false"
      const t = Math.max(
        0,
        Math.min(1, (vh - rect.top) / Math.max(1, vh - snapInY)),
      )
      setPeekVars(target, isMobile, t * 0.35)
    }

    const schedule = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(() => updateState(false))
      }
    }

    updateState(true)
    window.addEventListener("scroll", schedule, { passive: true })
    window.addEventListener("resize", schedule, { passive: true })

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      if (initRafId) window.cancelAnimationFrame(initRafId)
      window.removeEventListener("scroll", schedule)
      window.removeEventListener("resize", schedule)
      delete el.dataset.foldReady
      delete el.dataset.snapped
      delete el.dataset.snapImmediate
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
