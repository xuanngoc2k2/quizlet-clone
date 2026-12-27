import { Header } from "@/components/layout/Header"
import { BottomNav } from "@/components/layout/BottomNav"

export function EpsShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen-safe flex-col">
      <Header />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-24 pt-6 sm:px-6">{children}</main>
      <BottomNav />
    </div>
  )
}
