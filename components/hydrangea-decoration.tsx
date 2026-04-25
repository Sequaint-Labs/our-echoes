import { cn } from "@/lib/utils"

interface HydrangeaDecorationProps {
  className?: string
  position?: "bottom-left" | "bottom-right" | "both"
}

export function HydrangeaDecoration({ className, position = "both" }: HydrangeaDecorationProps) {
  // SVG path for a stylized hydrangea flower cluster
  const HydrangeaFlower = ({ flip = false }: { flip?: boolean }) => (
    <svg 
      viewBox="0 0 200 200" 
      className={cn(
        "w-32 h-32 md:w-48 md:h-48 lg:w-56 lg:h-56",
        flip && "scale-x-[-1]"
      )}
    >
      {/* Leaves */}
      <ellipse cx="60" cy="160" rx="40" ry="25" fill="#4a6741" opacity="0.8" transform="rotate(-30 60 160)" />
      <ellipse cx="140" cy="160" rx="40" ry="25" fill="#5a7751" opacity="0.9" transform="rotate(30 140 160)" />
      <ellipse cx="100" cy="170" rx="35" ry="20" fill="#4a6741" opacity="0.7" />
      
      {/* Hydrangea petals - multiple small flowers clustered */}
      {/* Center cluster */}
      <circle cx="100" cy="80" r="12" fill="#7eb3d8" opacity="0.9" />
      <circle cx="85" cy="70" r="10" fill="#92c4e8" opacity="0.85" />
      <circle cx="115" cy="70" r="11" fill="#86b8dc" opacity="0.9" />
      <circle cx="90" cy="90" r="11" fill="#7aadcf" opacity="0.85" />
      <circle cx="110" cy="90" r="10" fill="#8ec0e4" opacity="0.9" />
      
      {/* Left cluster */}
      <circle cx="65" cy="85" r="10" fill="#82b5d5" opacity="0.85" />
      <circle cx="55" cy="95" r="9" fill="#96c8eb" opacity="0.8" />
      <circle cx="70" cy="100" r="11" fill="#7eb3d8" opacity="0.9" />
      <circle cx="50" cy="80" r="8" fill="#a0cced" opacity="0.75" />
      
      {/* Right cluster */}
      <circle cx="135" cy="85" r="10" fill="#7aadcf" opacity="0.85" />
      <circle cx="145" cy="95" r="9" fill="#8ec0e4" opacity="0.8" />
      <circle cx="130" cy="100" r="11" fill="#86b8dc" opacity="0.9" />
      <circle cx="150" cy="80" r="8" fill="#9acaea" opacity="0.75" />
      
      {/* Top cluster */}
      <circle cx="100" cy="55" r="9" fill="#92c4e8" opacity="0.85" />
      <circle cx="85" cy="50" r="8" fill="#7eb3d8" opacity="0.8" />
      <circle cx="115" cy="50" r="8" fill="#8ec0e4" opacity="0.8" />
      <circle cx="100" cy="40" r="7" fill="#a0cced" opacity="0.7" />
      
      {/* Bottom cluster */}
      <circle cx="80" cy="110" r="10" fill="#7aadcf" opacity="0.85" />
      <circle cx="100" cy="115" r="9" fill="#86b8dc" opacity="0.9" />
      <circle cx="120" cy="110" r="10" fill="#82b5d5" opacity="0.85" />
      
      {/* Outer petals */}
      <circle cx="60" cy="65" r="7" fill="#96c8eb" opacity="0.7" />
      <circle cx="140" cy="65" r="7" fill="#92c4e8" opacity="0.7" />
      <circle cx="55" cy="110" r="8" fill="#8ec0e4" opacity="0.75" />
      <circle cx="145" cy="110" r="8" fill="#7eb3d8" opacity="0.75" />
      
      {/* Small accent dots - flower centers */}
      <circle cx="100" cy="80" r="2" fill="#f5f0e8" opacity="0.6" />
      <circle cx="85" cy="70" r="1.5" fill="#f5f0e8" opacity="0.5" />
      <circle cx="115" cy="70" r="1.5" fill="#f5f0e8" opacity="0.5" />
      <circle cx="65" cy="85" r="1.5" fill="#f5f0e8" opacity="0.5" />
      <circle cx="135" cy="85" r="1.5" fill="#f5f0e8" opacity="0.5" />
    </svg>
  )

  return (
    <div className={cn("fixed bottom-0 left-0 right-0 pointer-events-none z-0 overflow-hidden", className)}>
      {(position === "bottom-left" || position === "both") && (
        <div className="absolute bottom-0 left-0 -translate-x-1/4 translate-y-1/4">
          <HydrangeaFlower />
        </div>
      )}
      {(position === "bottom-right" || position === "both") && (
        <div className="absolute bottom-0 right-0 translate-x-1/4 translate-y-1/4">
          <HydrangeaFlower flip />
        </div>
      )}
    </div>
  )
}

export function HydrangeaCorner({ className, position = "bottom-right" }: { className?: string; position?: "bottom-left" | "bottom-right" }) {
  return (
    <div className={cn(
      "absolute pointer-events-none opacity-30",
      position === "bottom-right" && "bottom-0 right-0",
      position === "bottom-left" && "bottom-0 left-0",
      className
    )}>
      <svg 
        viewBox="0 0 150 150" 
        className={cn(
          "w-24 h-24 md:w-32 md:h-32",
          position === "bottom-left" && "scale-x-[-1]"
        )}
      >
        {/* Simplified corner hydrangea */}
        <ellipse cx="120" cy="130" rx="30" ry="18" fill="#4a6741" opacity="0.6" transform="rotate(-20 120 130)" />
        <circle cx="100" cy="100" r="15" fill="#7eb3d8" opacity="0.7" />
        <circle cx="115" cy="90" r="12" fill="#86b8dc" opacity="0.65" />
        <circle cx="125" cy="105" r="13" fill="#8ec0e4" opacity="0.7" />
        <circle cx="110" cy="115" r="11" fill="#7aadcf" opacity="0.65" />
        <circle cx="130" cy="120" r="10" fill="#92c4e8" opacity="0.6" />
      </svg>
    </div>
  )
}
