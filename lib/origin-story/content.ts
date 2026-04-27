// Origin Story is a platform-global record stored in `public.platform_settings`
// (see `lib/platform-settings/origin-story.ts`). This file is kept as a thin
// re-export so existing imports of `OriginStoryContent` / `OriginVisibility`
// continue to compile; new code should import directly from
// `@/lib/platform-settings/origin-story`.

export type {
  OriginStoryContent,
  OriginVisibility,
} from "@/lib/platform-settings/origin-story"

export { PLATFORM_ORIGIN_STORY_DEFAULTS as ORIGIN_STORY_DEFAULTS } from "@/lib/platform-settings/origin-story"
