import { readFileSync } from "node:fs"

const pkg = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url), "utf8"),
)

/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  env: {
    NEXT_PUBLIC_APP_VERSION:
      process.env.NEXT_PUBLIC_APP_VERSION || pkg.version || "0.0.0",
    NEXT_PUBLIC_GIT_COMMIT_SHA:
      process.env.VERCEL_GIT_COMMIT_SHA ||
      process.env.GITHUB_SHA ||
      process.env.NEXT_PUBLIC_GIT_COMMIT_SHA ||
      "",
    NEXT_PUBLIC_DEPLOY_ENV:
      process.env.VERCEL_ENV || process.env.NODE_ENV || "development",
  },
  // Allow loopback hosts as dev origins so RSC/HMR/dev assets are not
  // blocked when the browser uses 127.0.0.1 vs localhost. Without this,
  // Next.js 16 blocks dev resources cross-origin which breaks hydration
  // (and silently breaks form handlers like the auth login flow).
  allowedDevOrigins: ["127.0.0.1", "localhost"],
}

export default nextConfig
