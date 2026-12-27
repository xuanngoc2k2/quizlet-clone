"use client"

import { T } from "@/lib/i18n"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { useSession } from "next-auth/react"
import Link from "next/link"
import { api } from "@/lib/trpc-provider"
import { SetForm } from "@/components/set/SetForm"
import { Header } from "@/components/layout/Header"
import { BottomNav } from "@/components/layout/BottomNav"
import { Button } from "@/components/ui/Button"
import { LogIn } from "lucide-react"

export default function CreateSetPage({ searchParams }: { searchParams: { public?: string } }) {
  const router = useRouter()
  const { status } = useSession()
  const [loading, setLoading] = useState(false)
  const createSet = api.sets.create.useMutation()
  const utils = api.useUtils()
  const { data: canPublish } = api.sets.canPublish.useQuery(undefined, {
    enabled: status === "authenticated",
  })
  const [isPublic, setIsPublic] = useState(searchParams.public === "1")

  async function handleSubmit(data: {
    title: string
    description: string
    cards: { term: string; definition: string; type: "vocabulary" | "grammar" }[]
  }) {
    setLoading(true)
    try {
      const set = await createSet.mutateAsync({ ...data, isPublic: !!canPublish && isPublic })
      await utils.sets.list.invalidate()
      router.push(`/set/${set.id}`)
    } catch {
      setLoading(false)
    }
  }

  if (status === "unauthenticated") {
    return (
      <div className="flex min-h-screen-safe flex-col">
        <Header />
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-6 sm:px-6 md:px-8">
          <h1 className="mb-4 font-display text-2xl font-bold text-slate-900"><T k="Create Set" /></h1>
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 py-16 text-center">
            <LogIn className="mb-3 h-10 w-10 text-slate-400" />
            <p className="text-lg font-medium text-slate-500">Sign in to create sets</p>
            <p className="mb-6 text-sm text-slate-500">Your sets will be saved to your account</p>
            <Link href="/login">
              <Button variant="primary"><T k="Sign in" /></Button>
            </Link>
          </div>
        </main>
        <BottomNav />
      </div>
    )
  }

  return (
    <div className="flex min-h-screen-safe flex-col">
      <Header />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-6 sm:px-6 md:px-8">
        <h1 className="mb-6 font-display text-2xl font-bold text-slate-900"><T k="Create Set" /></h1>
        {canPublish && (
          <label className="mb-4 flex items-center gap-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="h-4 w-4 accent-primary-600"
            />
            Đăng lên Browse Sets (mọi người đều thấy)
          </label>
        )}
        <SetForm onSubmit={handleSubmit} submitLabel="Create Set" loading={loading} />
      </main>
      <BottomNav />
    </div>
  )
}
