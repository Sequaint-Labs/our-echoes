import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { HeaderWrapper } from "@/components/header-wrapper"
import { Footer } from "@/components/footer"
import { getTenantRequestContextFromHeaders } from "@/lib/tenancy/request-context"
import { getSiteOrigin } from "@/lib/env/site-origin"

export default async function CreateLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const headerStore = await headers()
  const requestContext = getTenantRequestContextFromHeaders(headerStore)

  // /create is canonical-host only. Memorial creation always happens on the
  // platform shell, never inside a tenant memorial site, so on a tenant host
  // bounce the visitor back to the canonical /create flow.
  if (requestContext.scope === "tenant") {
    const resolvedHost = requestContext.resolvedHost ?? ""
    const canonicalUrl = resolvedHost.endsWith(".localhost")
      ? "http://localhost:3000/create"
      : `${getSiteOrigin()}/create`
    redirect(canonicalUrl)
  }

  return (
    <div className="flex flex-col min-h-screen">
      <HeaderWrapper />
      <main className="flex-1">
        {children}
      </main>
      <Footer />
    </div>
  )
}
