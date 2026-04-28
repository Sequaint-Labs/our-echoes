import { SectionLoadingSkeleton } from "@/components/loading/section-loading-skeleton"

export default function PlatformAdminDonationsLoading() {
  return (
    <div className="space-y-4" aria-busy="true">
      <SectionLoadingSkeleton lines={2} />
      <SectionLoadingSkeleton lines={4} />
      <SectionLoadingSkeleton lines={6} />
      <SectionLoadingSkeleton lines={6} />
    </div>
  )
}
