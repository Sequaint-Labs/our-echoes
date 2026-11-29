import type { Metadata, Viewport } from 'next'
import { Cormorant_Garamond, Geist_Mono, Plus_Jakarta_Sans } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import { ConsentProvider } from '@/components/analytics/consent-provider'
import { ConsentBanner } from '@/components/analytics/consent-banner'
import { ConsentPreferencesDialog } from '@/components/analytics/consent-preferences-dialog'
import { GoogleTagManagerScripts } from '@/components/analytics/gtm-client'
import { GoogleTagManagerNoscript } from '@/components/analytics/gtm'
import { AppPostHogProvider } from '@/components/analytics/posthog-provider'
import { PostHogIdentify } from '@/components/analytics/posthog-identify'
import { RouteProgressBar } from '@/components/loading/route-progress-bar'
import { Toaster } from '@/components/ui/sonner'
import { CANONICAL_PLATFORM_ORIGIN } from '@/lib/env/site-origin'
import { getResolvedLayoutVersionForSite } from '@/lib/layouts/layout-version-catalog'
import { getMemorialBasics } from '@/lib/site-settings/memorial-basics'
import { resolveCurrentSite } from '@/lib/tenancy/site-resolver'
import { getResolvedThemeForSite } from '@/lib/themes/theme-catalog'
import { applyThemeToHtml, getSiteTheme } from '@/lib/site-theme/site-theme'
import './globals.css'

const cormorant = Cormorant_Garamond({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-heading",
  display: "swap",
})

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans-loaded",
  display: "swap",
})

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

export const metadata: Metadata = {
  metadataBase: new URL(CANONICAL_PLATFORM_ORIGIN),
  title: 'OurEchoes.org',
  description: 'Create and manage respectful memorial sites where families can share memories, photos, and tributes.',
  keywords: ['OurEchoes.org', 'memorial platform', 'tribute', 'memory sharing'],
  openGraph: {
    title: 'OurEchoes.org',
    description: 'A platform for creating respectful memorial sites and sharing memories.',
    type: 'website',
  },
}

export const viewport: Viewport = {
  themeColor: '#fafbf9',
  width: 'device-width',
  initialScale: 1,
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const siteContext = await resolveCurrentSite()
  const onTenantSurface =
    siteContext.source === "tenant-host" || siteContext.source === "query-param"
  const [resolvedTheme, resolvedLayoutVersion, memorialBasics, sitePalette] = await Promise.all([
    getResolvedThemeForSite(siteContext.site?.id ?? null),
    getResolvedLayoutVersionForSite(siteContext.site?.id ?? null),
    siteContext.site?.id ? getMemorialBasics(siteContext.site.id) : Promise.resolve(null),
    onTenantSurface && siteContext.site?.id
      ? getSiteTheme(siteContext.site.id)
      : Promise.resolve(null),
  ])
  const paletteStyle = applyThemeToHtml(sitePalette).style
  const memorialPersonName =
    (memorialBasics?.memorialName ?? siteContext.site?.name ?? '').trim()
  const memorialKnownAs = (memorialBasics?.memorialKnownAs ?? '').trim()

  return (
    <html
      lang="en"
      className={`${cormorant.variable} ${plusJakarta.variable} ${geistMono.variable}`}
    >
      <head>
        <meta name="text-scale" content="scale" />
        {paletteStyle ? (
          <style
            data-site-palette={sitePalette?.preset ?? ""}
            dangerouslySetInnerHTML={{ __html: paletteStyle }}
          />
        ) : null}
      </head>
      <body
        className="font-sans antialiased min-h-screen"
        data-site-id={siteContext.site?.id ?? ''}
        data-site-slug={siteContext.site?.slug ?? ''}
        data-site-name={siteContext.site?.name ?? ''}
        data-memorial-name={memorialPersonName}
        data-memorial-known-as={memorialKnownAs}
        data-site-source={siteContext.source}
        data-surface={onTenantSurface ? 'memorial' : 'platform'}
        data-theme-key={resolvedTheme.theme.key}
        data-theme-pinned={resolvedTheme.pinned ? 'true' : 'false'}
        data-theme-source={resolvedTheme.source}
        data-layout-version-key={resolvedLayoutVersion.version.key}
        data-layout-version-pinned={resolvedLayoutVersion.pinned ? 'true' : 'false'}
        data-layout-version-source={resolvedLayoutVersion.source}
        data-layout-version-rollback={resolvedLayoutVersion.rollbackAvailable ? 'true' : 'false'}
      >
        <RouteProgressBar />
        <GoogleTagManagerScripts />
        <GoogleTagManagerNoscript />
        <ConsentProvider>
          <AppPostHogProvider>
            <PostHogIdentify />
            {children}
            <Toaster position="top-center" />
          </AppPostHogProvider>
          <ConsentBanner />
          <ConsentPreferencesDialog />
        </ConsentProvider>
        <Analytics />
      </body>
    </html>
  )
}
