export type ThemeAssignmentState = {
  status: "idle" | "error" | "success"
  message: string | null
}

export const INITIAL_THEME_ASSIGNMENT_STATE: ThemeAssignmentState = {
  status: "idle",
  message: null,
}
