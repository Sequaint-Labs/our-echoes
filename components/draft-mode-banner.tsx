import Link from "next/link"

export function DraftModeBanner({ siteSlug }: { siteSlug: string }) {
  const setupHref = `/admin/site-setup?site=${encodeURIComponent(siteSlug)}`
  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900"
    >
      <div className="mx-auto flex max-w-5xl flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p>
          <span className="font-semibold">Draft mode</span> — only admins can see this site.
          Publish it when you&rsquo;re ready.
        </p>
        <Link
          href={setupHref}
          className="rounded-md border border-amber-700 bg-amber-700 px-3 py-1 text-xs font-medium text-white hover:bg-amber-800"
        >
          Publish now
        </Link>
      </div>
    </div>
  )
}
