import { cn } from "@/lib/utils"

interface GoldFlourishProps {
  className?: string
  variant?: "simple" | "ornate"
}

export function GoldFlourish({ className, variant = "simple" }: GoldFlourishProps) {
  if (variant === "ornate") {
    return (
      <div className={cn("flex items-center justify-center gap-4 py-4", className)}>
        <svg 
          viewBox="0 0 60 20" 
          className="w-16 h-5 text-gold"
          fill="currentColor"
        >
          <path d="M60 10c-5 0-8-3-10-6-2-3-4-4-8-4s-6 2-8 5c-2 3-5 5-10 5H0" 
                fill="none" 
                stroke="currentColor" 
                strokeWidth="1"
          />
          <circle cx="5" cy="10" r="2" />
          <circle cx="15" cy="8" r="1.5" />
          <circle cx="25" cy="6" r="1" />
        </svg>
        <div className="h-px flex-1 max-w-32 bg-gradient-to-r from-transparent via-gold to-transparent" />
        <svg 
          viewBox="0 0 60 20" 
          className="w-16 h-5 text-gold rotate-180"
          fill="currentColor"
        >
          <path d="M60 10c-5 0-8-3-10-6-2-3-4-4-8-4s-6 2-8 5c-2 3-5 5-10 5H0" 
                fill="none" 
                stroke="currentColor" 
                strokeWidth="1"
          />
          <circle cx="5" cy="10" r="2" />
          <circle cx="15" cy="8" r="1.5" />
          <circle cx="25" cy="6" r="1" />
        </svg>
      </div>
    )
  }

  return (
    <div className={cn("w-full h-px bg-gradient-to-r from-transparent via-gold to-transparent", className)} />
  )
}

export function LeafDivider({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center justify-center gap-3 py-6", className)}>
      <svg viewBox="0 0 40 20" className="w-10 h-5 text-gold">
        <path 
          d="M0 10 Q10 5 20 10 Q30 15 40 10" 
          fill="none" 
          stroke="currentColor" 
          strokeWidth="1.5"
        />
        <path 
          d="M18 10 Q20 6 22 10 Q20 14 18 10" 
          fill="currentColor"
        />
      </svg>
      <div className="h-px w-24 bg-gradient-to-r from-transparent via-gold to-transparent" />
      <svg viewBox="0 0 40 20" className="w-10 h-5 text-gold rotate-180">
        <path 
          d="M0 10 Q10 5 20 10 Q30 15 40 10" 
          fill="none" 
          stroke="currentColor" 
          strokeWidth="1.5"
        />
        <path 
          d="M18 10 Q20 6 22 10 Q20 14 18 10" 
          fill="currentColor"
        />
      </svg>
    </div>
  )
}
