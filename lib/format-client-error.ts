/** Readable message for Supabase PostgREST errors (they often stringify as `{}`). */
export function formatClientError(error: unknown): string {
  if (error && typeof error === "object") {
    const e = error as {
      message?: string
      details?: string
      hint?: string
      code?: string
    }
    const parts = [e.message, e.details, e.hint].filter(
      (p): p is string => typeof p === "string" && p.length > 0,
    )
    if (parts.length > 0) {
      return parts.join(" — ")
    }
    if (typeof e.code === "string" && e.code.length > 0) {
      return `Error code: ${e.code}`
    }
  }
  if (error instanceof Error && error.message) {
    return error.message
  }
  return "Something went wrong"
}
