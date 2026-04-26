import type { SVGProps } from "react"

type EchoesMarkProps = SVGProps<SVGSVGElement> & {
  size?: number
  /**
   * When true, omits the cream rounded-square plate so the mark
   * sits transparently on whatever surface it's placed against.
   * The rings still use the brand brown.
   */
  plain?: boolean
}

/**
 * The OurEchoes mark: concentric brown rings radiating from a
 * center dot, mirroring the favicon at app/icon.svg. Used inline
 * across header / footer / auth surfaces for subtle brand recall.
 */
export function EchoesMark({
  size = 20,
  plain = false,
  className,
  ...rest
}: EchoesMarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
      {...rest}
    >
      {!plain ? <rect width="32" height="32" rx="7" fill="#f7f1e3" /> : null}
      <circle cx="16" cy="16" r="3" fill="currentColor" />
      <circle
        cx="16"
        cy="16"
        r="6.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeOpacity="0.7"
      />
      <circle
        cx="16"
        cy="16"
        r="10"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeOpacity="0.45"
      />
      <circle
        cx="16"
        cy="16"
        r="13"
        stroke="currentColor"
        strokeWidth="1"
        strokeOpacity="0.22"
      />
    </svg>
  )
}
