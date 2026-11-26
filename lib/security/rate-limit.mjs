// Pure ESM in-memory sliding-window rate limiter.
// Bounded in size so long-lived server processes do not leak memory.

const DEFAULT_MAX_ENTRIES = 10_000

export function createRateLimiter({
  nowFn = () => Date.now(),
  maxEntries = DEFAULT_MAX_ENTRIES,
} = {}) {
  const buckets = new Map()

  function pruneOldestIfNeeded() {
    while (buckets.size >= maxEntries) {
      const oldestKey = buckets.keys().next().value
      if (oldestKey === undefined) break
      buckets.delete(oldestKey)
    }
  }

  function check(key, { limit, windowMs }) {
    if (typeof key !== "string" || !key.trim()) {
      return { ok: true, remaining: limit, retryAfterSeconds: 0 }
    }
    const safeLimit = Math.max(1, Number(limit) || 1)
    const safeWindowMs = Math.max(1000, Number(windowMs) || 60_000)
    const now = nowFn()
    const cutoff = now - safeWindowMs

    const existing = buckets.get(key) ?? []
    const recent = existing.filter((ts) => ts > cutoff)

    if (recent.length >= safeLimit) {
      const oldest = recent[0]
      const retryAfterMs = Math.max(1000, oldest + safeWindowMs - now)
      buckets.set(key, recent)
      return {
        ok: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      }
    }

    if (!buckets.has(key)) {
      pruneOldestIfNeeded()
    }
    recent.push(now)
    buckets.set(key, recent)

    return {
      ok: true,
      remaining: Math.max(0, safeLimit - recent.length),
      retryAfterSeconds: 0,
    }
  }

  function reset() {
    buckets.clear()
  }

  return { check, reset }
}

const defaultLimiter = createRateLimiter()

export function checkRateLimit(key, options) {
  return defaultLimiter.check(key, options)
}
