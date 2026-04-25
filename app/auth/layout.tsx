import { HydrangeaDecoration } from "@/components/hydrangea-decoration"

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative">
      <HydrangeaDecoration />
      <div className="relative z-10 w-full max-w-md">
        {children}
      </div>
    </div>
  )
}
