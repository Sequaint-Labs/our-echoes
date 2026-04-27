#!/usr/bin/env node
// Pre-warms the local Next.js dev server by sequentially hitting the most-used
// routes after `next dev --webpack` boots, so the first user click on the menu
// doesn't sit on Webpack compiling for 20-50 seconds. Stopgap workaround until
// Turbopack stabilizes (see Linear ECHO-19 / docs/memory/CHANGELOG.md).
//
// Pure ESM, zero runtime dependencies (Node built-in `fetch`).
// Disabled in production / Vercel / CI; honors OURECHOES_PREWARM=0.

if (
  process.env.NODE_ENV === "production" ||
  process.env.VERCEL === "1" ||
  process.env.CI === "true" ||
  process.env.OURECHOES_PREWARM === "0"
) {
  process.exit(0);
}

const HOST =
  process.env.OURECHOES_PREWARM_HOST ||
  `http://localhost:${process.env.PORT || "3000"}`;

const ROUTES = [
  "/",
  "/about",
  "/gallery",
  "/messages",
  "/timeline",
  "/contribute",
  "/my-contributions",
  "/auth/login",
  "/create",
  "/admin",
  "/admin/site-setup",
  "/admin/members",
  "/admin/homepage-settings",
  "/admin/timeline",
  "/admin/danger-zone",
  // /admin/approvals dropped — route does not exist in app/.
  "/platform-admin",
  "/platform-admin/users",
  "/platform-admin/sites",
  "/platform-admin/origin-story",
  "/platform-admin/moderation/accounts",
  "/platform-admin/reporting/media",
];

const READY_TIMEOUT_MS = 120_000;
const READY_POLL_MS = 500;
const REQUEST_TIMEOUT_MS = 90_000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchWithTimeout(url, timeoutMs) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: ac.signal, redirect: "manual" });
  } finally {
    clearTimeout(t);
  }
}

async function waitForReady() {
  const start = Date.now();
  while (Date.now() - start < READY_TIMEOUT_MS) {
    try {
      const res = await fetchWithTimeout(HOST + "/", 5_000);
      // Any HTTP response means the server is up. Even 500s mean "alive".
      if (res && typeof res.status === "number") return true;
    } catch {
      // Connection refused / timeout — keep polling.
    }
    await sleep(READY_POLL_MS);
  }
  return false;
}

async function prewarm() {
  const ready = await waitForReady();
  if (!ready) {
    // Silent: pre-warming must never block or fail the dev experience.
    return;
  }

  const overallStart = Date.now();
  let okCount = 0;
  for (const route of ROUTES) {
    const url = HOST + route;
    const t0 = Date.now();
    try {
      const res = await fetchWithTimeout(url, REQUEST_TIMEOUT_MS);
      // Drain body so Next finishes rendering / bundling before we move on.
      try {
        await res.arrayBuffer();
      } catch {}
      const ms = Date.now() - t0;
      console.log(
        `[prewarm] ${route} ${res.status} (compiled in ${ms}ms)`,
      );
      okCount += 1;
    } catch (err) {
      const ms = Date.now() - t0;
      const msg = err && err.message ? err.message : String(err);
      console.log(`[prewarm] ${route} ERROR after ${ms}ms: ${msg}`);
    }
  }
  const totalMs = Date.now() - overallStart;
  console.log(
    `[prewarm] done — ${okCount}/${ROUTES.length} routes warmed in ${totalMs}ms`,
  );
}

prewarm().catch(() => {
  // Never propagate failures.
});
