export type LayoutVersionState = {
  status: "idle" | "error" | "success"
  message: string | null
}

export const INITIAL_LAYOUT_VERSION_STATE: LayoutVersionState = {
  status: "idle",
  message: null,
}
