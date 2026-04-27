/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  // Allow loopback hosts as dev origins so RSC/HMR/dev assets are not
  // blocked when the browser uses 127.0.0.1 vs localhost. Without this,
  // Next.js 16 blocks dev resources cross-origin which breaks hydration
  // (and silently breaks form handlers like the auth login flow).
  allowedDevOrigins: ["127.0.0.1", "localhost"],
}

export default nextConfig
