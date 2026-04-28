import { SectionLoadingSkeleton } from "@/components/loading/section-loading-skeleton"

export default function PlatformAdminSitesLoading() {
  return (
    <div className="space-y-6" aria-busy="true">
      <SectionLoadingSkeleton lines={3} />
      <SectionLoadingSkeleton lines={8} />
    </div>
  )
}
