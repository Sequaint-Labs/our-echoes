export const ORIGIN_VISIBILITY_VALUES = ["off", "light", "full"]
export const SUPPORT_PROMPT_MODE_VALUES = ["off", "footer_only", "footer_and_page"]

/**
 * @param {unknown} value
 * @returns {"off" | "light" | "full"}
 */
export function normalizeOriginVisibility(value) {
  if (typeof value !== "string") return "light"
  const normalized = value.trim().toLowerCase()
  if (normalized === "off" || normalized === "light" || normalized === "full") {
    return normalized
  }
  return "light"
}

/**
 * @param {"off" | "light" | "full"} visibility
 * @returns {boolean}
 */
export function shouldRenderOriginSurface(visibility) {
  return visibility !== "off"
}

/**
 * @param {unknown} value
 * @returns {"off" | "footer_only" | "footer_and_page"}
 */
export function normalizeSupportPromptMode(value) {
  if (typeof value !== "string") return "footer_and_page"
  const normalized = value.trim().toLowerCase()
  if (normalized === "off" || normalized === "footer_only" || normalized === "footer_and_page") {
    return normalized
  }
  return "footer_and_page"
}
