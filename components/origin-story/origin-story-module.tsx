import Link from "next/link"
import { ArrowRight, ExternalLink } from "lucide-react"
import { EchoesMark } from "@/components/branding/echoes-mark"
import type { OriginStoryContent } from "@/lib/platform-settings/origin-story"
import { shouldRenderOriginSurface } from "@/lib/origin-story/visibility.mjs"
import { cn } from "@/lib/utils"

type OriginStoryModuleProps = {
  content: OriginStoryContent
  variant?: "light" | "dark"
}

function splitParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0)
}

function remainingStoryParagraphs(excerpt: string, storyBody: string): string[] {
  const excerptParts = splitParagraphs(excerpt)
  const fullParts = splitParagraphs(storyBody)
  if (fullParts.length <= 1) return []
  const normalizedFirst = (excerptParts[0] ?? "").trim().toLowerCase()
  return fullParts.filter((para, index) => {
    if (index === 0 && normalizedFirst && para.trim().toLowerCase() === normalizedFirst) {
      return false
    }
    return true
  })
}

export function OriginStoryModule({
  content,
  variant = "light",
}: OriginStoryModuleProps) {
  if (!shouldRenderOriginSurface(content.homeVisibility)) {
    return null
  }

  const isFull = content.homeVisibility === "full"
  const bodyText = isFull ? content.storyBody : content.homeExcerpt
  const paragraphs = splitParagraphs(bodyText)
  const extraParagraphs = isFull
    ? []
    : remainingStoryParagraphs(content.homeExcerpt, content.storyBody)
  const isDark = variant === "dark"

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl px-6 py-8 sm:px-10 sm:py-11",
        isDark
          ? "border border-white/15 bg-white/[0.06] text-[#F4F7F5] shadow-sm backdrop-blur-xs"
          : "border border-border bg-card text-foreground shadow-xs",
      )}
    >
      <div
        className={cn(
          "flex items-center gap-2.5 text-xs font-medium uppercase tracking-[0.14em]",
          isDark ? "text-[#B6CBC4]" : "text-muted-foreground",
        )}
      >
        <EchoesMark
          size={18}
          plain
          className={isDark ? "text-[#C4A47C]" : "text-primary/75"}
        />
        <span>Founder&apos;s note &middot; Open source</span>
      </div>

      <h2
        className={cn(
          "mt-3 font-serif text-2xl font-medium tracking-tight sm:text-3xl",
          isDark ? "text-white" : "text-primary",
        )}
      >
        {content.homeTitle}
      </h2>

      <div
        className={cn(
          "mt-4 max-w-2xl space-y-4 text-base leading-relaxed sm:text-[17px]",
          isDark ? "text-[#E4ECE9]" : "text-foreground/85",
        )}
      >
        {paragraphs.map((para, idx) => (
          <p key={idx}>{para}</p>
        ))}

        {extraParagraphs.length > 0 ? (
          <details
            className={cn(
              "editorial-disclosure pt-1",
              isDark ? "text-[#E7CBA5]" : "text-primary",
            )}
          >
            <summary className="text-sm font-medium underline decoration-current/50 underline-offset-4 hover:opacity-85">
              Read the rest of Bryan&apos;s note &mdash; and why OurEchoes is open source
            </summary>
            <div
              className={cn(
                "editorial-disclosure-body mt-4 space-y-4 border-l-2 pl-4 text-base leading-relaxed sm:text-[17px]",
                isDark
                  ? "border-[#C4A47C]/55 text-[#DCE7E3]"
                  : "border-primary/30 text-foreground/85",
              )}
            >
              {extraParagraphs.map((para, idx) => (
                <p key={idx}>{para}</p>
              ))}
            </div>
          </details>
        ) : null}
      </div>

      <div
        className={cn(
          "mt-7 flex flex-col gap-4 border-t pt-6 sm:flex-row sm:items-end sm:justify-between",
          isDark ? "border-white/15" : "border-border",
        )}
      >
        <div>
          <p
            className={cn(
              "font-serif text-xl font-medium",
              isDark ? "text-white" : "text-foreground",
            )}
          >
            Bryan Nelson
          </p>
          <p
            className={cn(
              "text-xs",
              isDark ? "text-[#B6CBC4]" : "text-muted-foreground",
            )}
          >
            Founder, OurEchoes.org &middot; Open source (GNU AGPL v3.0)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-sm">
          <Link
            href="/our-story"
            className={cn(
              "inline-flex items-center gap-1.5 font-medium underline underline-offset-4 transition-opacity hover:opacity-85",
              isDark
                ? "text-white decoration-[#C4A47C]/70"
                : "text-primary decoration-primary/40",
            )}
          >
            <span>Read the full story</span>
            <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
          </Link>
          <a
            href="https://github.com/Sequaint-Labs/our-echoes"
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              "inline-flex items-center gap-1 transition-colors",
              isDark
                ? "text-[#C7D8D3] hover:text-white"
                : "text-muted-foreground hover:text-primary",
            )}
          >
            <span>Source on GitHub</span>
            <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
          </a>
          <a
            href="https://peter.tudhopenelson.com"
            target="_blank"
            rel="noopener noreferrer"
            className={cn(
              "inline-flex items-center gap-1 transition-colors",
              isDark
                ? "text-[#C7D8D3] hover:text-white"
                : "text-muted-foreground hover:text-primary",
            )}
          >
            <span>Visit peter.tudhopenelson.com</span>
            <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  )
}
