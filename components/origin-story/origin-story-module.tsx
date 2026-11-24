import Link from "next/link"
import { ArrowRight, ExternalLink } from "lucide-react"
import { EchoesMark } from "@/components/branding/echoes-mark"
import { GoldFlourish } from "@/components/gold-flourish"
import type { OriginStoryContent } from "@/lib/platform-settings/origin-story"
import { shouldRenderOriginSurface } from "@/lib/origin-story/visibility.mjs"

type OriginStoryModuleProps = {
  content: OriginStoryContent
}

export function OriginStoryModule({ content }: OriginStoryModuleProps) {
  if (!shouldRenderOriginSurface(content.homeVisibility)) {
    return null
  }

  const bodyText =
    content.homeVisibility === "full" ? content.storyBody : content.homeExcerpt

  return (
    <div className="relative overflow-hidden rounded-2xl border border-gold/30 bg-card px-6 py-8 shadow-xs sm:px-10 sm:py-10">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-6 top-3 select-none font-serif text-7xl leading-none text-gold/20 sm:text-8xl"
      >
        &ldquo;
      </span>

      <div className="flex items-center gap-2.5 text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
        <EchoesMark size={18} plain className="text-primary/70" />
        <span>A Note from the Founder</span>
      </div>

      <h2 className="mt-3 font-serif text-2xl font-medium tracking-tight text-primary sm:text-3xl">
        {content.homeTitle}
      </h2>

      <p className="mt-4 max-w-2xl text-base leading-relaxed text-foreground/85 sm:text-[17px]">
        {bodyText}
      </p>

      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        After my father, Peter Nelson, passed away in March 2026, our family built{" "}
        <a
          href="https://peter.tudhopenelson.com"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-primary underline decoration-gold/50 underline-offset-4 hover:text-primary/80"
        >
          peter.tudhopenelson.com
        </a>{" "}
        so everyone who loved him had one calm, lasting home to share photographs and memories. OurEchoes.org exists so every family can have that same quiet space — free forever.
      </p>

      <GoldFlourish className="my-6" />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-serif italic text-lg text-primary">
            With warmth,
          </p>
          <p className="font-serif text-xl font-medium text-foreground">
            Bryan Nelson
          </p>
          <p className="text-xs text-muted-foreground">
            Founder, OurEchoes.org &middot; In memory of Peter Nelson
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-sm">
          <Link
            href="/our-story"
            className="inline-flex items-center gap-1.5 font-medium text-primary underline decoration-gold/60 underline-offset-4 hover:text-primary/80"
          >
            Read the full story
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <a
            href="https://peter.tudhopenelson.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-muted-foreground hover:text-primary transition-colors"
          >
            Visit Peter&apos;s memorial
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  )
}
