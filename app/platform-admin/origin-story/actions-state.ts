export type OriginStorySettingsState = {
  status: "idle" | "error" | "success"
  message: string | null
}

export const INITIAL_ORIGIN_STORY_SETTINGS_STATE: OriginStorySettingsState = {
  status: "idle",
  message: null,
}
