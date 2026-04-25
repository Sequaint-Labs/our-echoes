import { HeaderWrapper } from "@/components/header-wrapper"
import { Footer } from "@/components/footer"

export default function MainLayout({
  children,
}: {
  children: React.ReactNode
}) {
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
