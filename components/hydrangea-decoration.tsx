import { cn } from "@/lib/utils"

interface HydrangeaDecorationProps {
  className?: string
  position?: "bottom-left" | "bottom-right" | "both"
}

const FLORET_POSITIONS: Array<{ cx: number; cy: number; scale: number; rotate: number }> = [
  { cx: 98, cy: 76, scale: 1.05, rotate: -8 },
  { cx: 74, cy: 84, scale: 0.92, rotate: -24 },
  { cx: 122, cy: 82, scale: 0.95, rotate: 18 },
  { cx: 88, cy: 56, scale: 0.86, rotate: -14 },
  { cx: 112, cy: 58, scale: 0.84, rotate: 22 },
  { cx: 64, cy: 66, scale: 0.78, rotate: -32 },
  { cx: 134, cy: 66, scale: 0.78, rotate: 28 },
  { cx: 84, cy: 102, scale: 0.9, rotate: 12 },
  { cx: 112, cy: 102, scale: 0.88, rotate: -16 },
  { cx: 56, cy: 96, scale: 0.76, rotate: 35 },
  { cx: 140, cy: 98, scale: 0.76, rotate: -28 },
  { cx: 98, cy: 42, scale: 0.72, rotate: 6 },
  { cx: 98, cy: 116, scale: 0.8, rotate: -4 },
]

function Floret({
  cx,
  cy,
  scale,
  rotate,
}: {
  cx: number
  cy: number
  scale: number
  rotate: number
}) {
  return (
    <g transform={`translate(${cx} ${cy}) rotate(${rotate}) scale(${scale})`}>
      <g className="text-primary/[0.07]" fill="currentColor">
        <path d="M0 -2 C -6 -9, -13 -16, 0 -22 C 13 -16, 6 -9, 0 -2 Z" />
        <path d="M2 0 C 9 -6, 16 -13, 22 0 C 16 13, 9 6, 2 0 Z" />
        <path d="M0 2 C 6 9, 13 16, 0 22 C -13 16, -6 9, 0 2 Z" />
        <path d="M-2 0 C -9 6, -16 13, -22 0 C -16 -13, -9 -6, -2 0 Z" />
      </g>
      <g
        className="text-gold/25"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M0 -2 C -6 -9, -13 -16, 0 -22 C 13 -16, 6 -9, 0 -2 Z" />
        <path d="M2 0 C 9 -6, 16 -13, 22 0 C 16 13, 9 6, 2 0 Z" />
        <path d="M0 2 C 6 9, 13 16, 0 22 C -13 16, -6 9, 0 2 Z" />
        <path d="M-2 0 C -9 6, -16 13, -22 0 C -16 -13, -9 -6, -2 0 Z" />
        <path d="M0 -4 L0 -13 M4 0 L13 0 M0 4 L0 13 M-4 0 L-13 0" strokeWidth="0.55" opacity="0.65" />
      </g>
      <circle cx="0" cy="0" r="1.6" className="text-gold/35" fill="currentColor" />
    </g>
  )
}

function BotanicalHydrangea({ flip = false, className }: { flip?: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 220 220"
      aria-hidden="true"
      className={cn(
        "w-36 h-36 md:w-52 md:h-52 lg:w-64 lg:h-64 select-none",
        flip && "scale-x-[-1]",
        className,
      )}
    >
      {/* Subtle botanical washes using palette primary */}
      <g className="text-primary/[0.06]" fill="currentColor">
        <path d="M96 142 C 64 138, 34 156, 24 182 C 54 186, 84 170, 98 148 Z" />
        <path d="M104 146 C 136 142, 166 158, 180 186 C 148 188, 118 174, 102 152 Z" />
        <path d="M98 162 C 82 178, 76 198, 84 214 C 102 204, 112 184, 104 164 Z" />
      </g>

      {/* Delicate stem and veined botanical leaves */}
      <g
        className="text-gold/25"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M98 118 C 99 148, 95 182, 86 216" strokeWidth="1.2" />
        <path d="M98 132 C 86 120, 76 108, 70 98" strokeWidth="0.85" />
        <path d="M99 130 C 112 118, 122 108, 128 98" strokeWidth="0.85" />

        {/* Left leaf */}
        <path
          d="M96 144 C 64 138, 34 156, 24 182 C 54 186, 84 170, 97 148"
          strokeWidth="1"
        />
        <path d="M95 146 C 72 154, 48 166, 26 181" strokeWidth="0.75" />
        <path d="M74 154 L 62 146 M60 162 L 46 155 M68 158 L 62 172 M52 167 L 46 179" strokeWidth="0.55" />

        {/* Right leaf */}
        <path
          d="M102 148 C 136 142, 166 158, 180 186 C 148 188, 118 174, 101 152"
          strokeWidth="1"
        />
        <path d="M103 150 C 128 158, 154 170, 178 185" strokeWidth="0.75" />
        <path d="M126 157 L 138 149 M144 166 L 158 159 M132 161 L 138 176 M150 170 L 156 183" strokeWidth="0.55" />
      </g>

      {/* Four-petal hydrangea blossom head */}
      {FLORET_POSITIONS.map((f, idx) => (
        <Floret key={idx} cx={f.cx} cy={f.cy} scale={f.scale} rotate={f.rotate} />
      ))}
    </svg>
  )
}

export function HydrangeaDecoration({ className, position = "both" }: HydrangeaDecorationProps) {
  return (
    <div
      aria-hidden="true"
      className={cn("fixed bottom-0 left-0 right-0 pointer-events-none z-0 overflow-hidden", className)}
    >
      {(position === "bottom-left" || position === "both") && (
        <div className="absolute bottom-0 left-0 -translate-x-1/5 translate-y-1/5">
          <BotanicalHydrangea />
        </div>
      )}
      {(position === "bottom-right" || position === "both") && (
        <div className="absolute bottom-0 right-0 translate-x-1/5 translate-y-1/5">
          <BotanicalHydrangea flip />
        </div>
      )}
    </div>
  )
}

export function HydrangeaCorner({
  className,
  position = "bottom-right",
}: {
  className?: string
  position?: "bottom-left" | "bottom-right"
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "absolute pointer-events-none",
        position === "bottom-right" && "bottom-0 right-0",
        position === "bottom-left" && "bottom-0 left-0",
        className,
      )}
    >
      <BotanicalHydrangea
        flip={position === "bottom-right"}
        className="w-24 h-24 md:w-32 md:h-32"
      />
    </div>
  )
}
