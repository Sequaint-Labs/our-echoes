import { cn } from "@/lib/utils"

export function BotanicalRuleDivider({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("flex items-center justify-center gap-4 py-4 text-primary/45", className)}
    >
      <div className="h-px w-20 bg-gradient-to-r from-transparent to-border sm:w-28" />
      <svg viewBox="0 0 36 20" className="h-4 w-8 shrink-0" fill="none">
        <path
          d="M4 10 C 12 10, 22 10, 32 10"
          stroke="currentColor"
          strokeWidth="1"
          strokeLinecap="round"
        />
        <path
          d="M18 10 C 18 4, 24 2, 27 5 C 24 8, 21 10, 18 10 Z"
          fill="currentColor"
          fillOpacity="0.22"
          stroke="currentColor"
          strokeWidth="1"
          strokeLinejoin="round"
        />
        <path
          d="M18 10 C 15 15, 10 17, 7 14 C 10 11, 14 10, 18 10 Z"
          fill="currentColor"
          fillOpacity="0.16"
          stroke="currentColor"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      </svg>
      <div className="h-px w-20 bg-gradient-to-l from-transparent to-border sm:w-28" />
    </div>
  )
}

export function ServiceCardVignette({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 220 128"
      aria-hidden="true"
      className={cn("h-28 w-full", className)}
      fill="none"
    >
      <rect x="0" y="0" width="220" height="128" rx="12" className="fill-secondary/75" />
      {/* Back folded card */}
      <rect
        x="48"
        y="22"
        width="102"
        height="84"
        rx="6"
        className="fill-card stroke-border"
        strokeWidth="1.25"
      />
      {/* Front printed service program card */}
      <rect
        x="72"
        y="16"
        width="100"
        height="94"
        rx="6"
        className="fill-card stroke-primary/25"
        strokeWidth="1.25"
      />
      <line x1="94" y1="30" x2="150" y2="30" className="stroke-primary/55" strokeWidth="2" strokeLinecap="round" />
      <line x1="102" y1="39" x2="142" y2="39" stroke="#C4A47C" strokeWidth="1.5" strokeLinecap="round" />
      {/* Minimal QR grid block */}
      <rect
        x="104"
        y="50"
        width="36"
        height="36"
        rx="4"
        className="fill-secondary/70 stroke-primary/30"
        strokeWidth="1"
      />
      <rect x="110" y="56" width="8" height="8" rx="1" className="fill-primary/75" />
      <rect x="126" y="56" width="8" height="8" rx="1" className="fill-primary/75" />
      <rect x="110" y="72" width="8" height="8" rx="1" className="fill-primary/75" />
      <rect x="122" y="68" width="4" height="4" className="fill-primary/65" />
      <rect x="129" y="74" width="5" height="6" className="fill-primary/65" />
      <line x1="98" y1="97" x2="146" y2="97" className="stroke-muted-foreground/45" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

export function SlideshowVignette({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 220 128"
      aria-hidden="true"
      className={cn("h-28 w-full", className)}
      fill="none"
    >
      <rect x="0" y="0" width="220" height="128" rx="12" className="fill-secondary/75" />
      {/* Outer display frame */}
      <rect
        x="26"
        y="16"
        width="168"
        height="92"
        rx="8"
        className="fill-card stroke-primary/25"
        strokeWidth="1.25"
      />
      {/* Left main natural-aspect photograph frame */}
      <rect
        x="36"
        y="26"
        width="92"
        height="72"
        rx="5"
        className="fill-secondary stroke-border"
        strokeWidth="1"
      />
      <path
        d="M36 82 L64 58 L84 74 L102 60 L128 84 L128 98 L36 98 Z"
        className="fill-primary/18"
      />
      <circle cx="56" cy="45" r="7" fill="#C4A47C" fillOpacity="0.45" />
      {/* Right side caption + play bar */}
      <rect x="138" y="28" width="46" height="32" rx="4" className="fill-muted/85" />
      <line x1="138" y1="70" x2="180" y2="70" className="stroke-primary/50" strokeWidth="2" strokeLinecap="round" />
      <line x1="138" y1="78" x2="170" y2="78" className="stroke-muted-foreground/40" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="146" cy="91" r="6" className="fill-primary/80" />
      <path d="M144.5 88.3 L149 91 L144.5 93.7 Z" className="fill-primary-foreground" />
      <line x1="157" y1="91" x2="182" y2="91" className="stroke-border" strokeWidth="2" strokeLinecap="round" />
      <line x1="88" y1="114" x2="132" y2="114" className="stroke-primary/35" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

export function ArchiveAlbumVignette({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 220 128"
      aria-hidden="true"
      className={cn("h-28 w-full", className)}
      fill="none"
    >
      <rect x="0" y="0" width="220" height="128" rx="12" className="fill-secondary/75" />
      {/* Open linen album spread */}
      <rect
        x="28"
        y="20"
        width="164"
        height="88"
        rx="6"
        className="fill-card stroke-primary/25"
        strokeWidth="1.25"
      />
      <line x1="110" y1="22" x2="110" y2="106" className="stroke-border" strokeWidth="1.25" />
      {/* Left page tucked photograph */}
      <rect
        x="42"
        y="32"
        width="54"
        height="46"
        rx="4"
        className="fill-secondary/80 stroke-border"
        strokeWidth="1"
      />
      <path
        d="M42 66 L58 52 L72 63 L83 54 L96 67 L96 78 L42 78 Z"
        className="fill-primary/20"
      />
      <circle cx="80" cy="44" r="4.5" fill="#C4A47C" fillOpacity="0.5" />
      <line x1="46" y1="88" x2="92" y2="88" className="stroke-muted-foreground/45" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="54" y1="95" x2="84" y2="95" className="stroke-muted-foreground/30" strokeWidth="1.5" strokeLinecap="round" />
      {/* Right page letter lines + warm bookmark ribbon */}
      <line x1="124" y1="36" x2="174" y2="36" className="stroke-primary/55" strokeWidth="2" strokeLinecap="round" />
      <line x1="124" y1="47" x2="178" y2="47" className="stroke-muted-foreground/35" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="124" y1="55" x2="172" y2="55" className="stroke-muted-foreground/35" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="124" y1="63" x2="176" y2="63" className="stroke-muted-foreground/35" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="124" y1="71" x2="160" y2="71" className="stroke-muted-foreground/35" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M164 82 L176 82 L176 108 L170 103 L164 108 Z" fill="#C4A47C" fillOpacity="0.55" />
    </svg>
  )
}

export function FounderBandMotif({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 260 220"
      aria-hidden="true"
      className={cn("pointer-events-none select-none text-white/[0.08]", className)}
      fill="none"
    >
      <path
        d="M235 210 C 195 155, 165 110, 128 32"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M178 130 C 142 126, 118 106, 110 80 C 136 82, 162 102, 178 130 Z"
        fill="currentColor"
      />
      <path
        d="M158 94 C 188 76, 214 58, 224 32 C 194 38, 170 64, 158 94 Z"
        fill="currentColor"
      />
      <path
        d="M202 164 C 166 164, 138 148, 126 122 C 154 122, 182 140, 202 164 Z"
        fill="currentColor"
      />
    </svg>
  )
}
