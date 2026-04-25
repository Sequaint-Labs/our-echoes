import type { Metadata, Viewport } from 'next'
import { Bodoni_Moda, Geist_Mono } from 'next/font/google'
import { GoogleAnalytics } from '@next/third-parties/google'
import { Analytics } from '@vercel/analytics/next'
import { AppPostHogProvider } from '@/components/analytics/posthog-provider'
import { Toaster } from '@/components/ui/sonner'
import { getResolvedLayoutVersionForSite } from '@/lib/layouts/layout-version-catalog'
import { resolveCurrentSite } from '@/lib/tenancy/site-resolver'
import { getResolvedThemeForSite } from '@/lib/themes/theme-catalog'
import './globals.css'

/** Google Analytics 4 — override with NEXT_PUBLIC_GA_MEASUREMENT_ID in env if needed */
const GA_MEASUREMENT_ID =
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? 'G-5H70HF4BWB'

// Bodoni Moda for headings (Bodoni-style font)
const bodoni = Bodoni_Moda({ 
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700", "800", "900"],
  variable: "--font-heading",
  display: "swap",
})

// Optima fallback stack - Optima is a system font on macOS
// We use a CSS font stack with similar humanist sans-serif alternatives
const geistMono = Geist_Mono({ 
  subsets: ["latin"],
  variable: "--font-mono"
})

export const metadata: Metadata = {
  title: 'Our Echoes',
  description: 'Create and manage respectful memorial sites where families can share memories, photos, and tributes.',
  keywords: ['Our Echoes', 'memorial platform', 'tribute', 'memory sharing'],
  openGraph: {
    title: 'Our Echoes',
    description: 'A platform for creating respectful memorial sites and sharing memories.',
    type: 'website',
  },
}

export const viewport: Viewport = {
  themeColor: '#f5f0e8',
  width: 'device-width',
  initialScale: 1,
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const siteContext = await resolveCurrentSite()
  const [resolvedTheme, resolvedLayoutVersion] = await Promise.all([
    getResolvedThemeForSite(siteContext.site?.id ?? null),
    getResolvedLayoutVersionForSite(siteContext.site?.id ?? null),
  ])

  return (
    <html lang="en" className={`${bodoni.variable} ${geistMono.variable}`}>
      <body
        className="font-sans antialiased min-h-screen"
        data-site-slug={siteContext.site?.slug ?? ''}
        data-site-name={siteContext.site?.name ?? ''}
        data-site-source={siteContext.source}
        data-theme-key={resolvedTheme.theme.key}
        data-theme-pinned={resolvedTheme.pinned ? 'true' : 'false'}
        data-theme-source={resolvedTheme.source}
        data-layout-version-key={resolvedLayoutVersion.version.key}
        data-layout-version-pinned={resolvedLayoutVersion.pinned ? 'true' : 'false'}
        data-layout-version-source={resolvedLayoutVersion.source}
        data-layout-version-rollback={resolvedLayoutVersion.rollbackAvailable ? 'true' : 'false'}
      >
        <AppPostHogProvider>
          {children}
          <Toaster position="top-center" />
        </AppPostHogProvider>
        <GoogleAnalytics gaId={GA_MEASUREMENT_ID} />
        <Analytics />
      </body>
    </html>
  )
}
