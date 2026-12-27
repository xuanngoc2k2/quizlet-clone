"use client"

import { T } from "@/lib/i18n"

import { useParams, useRouter } from "next/navigation"
import { useState } from "react"
import { api } from "@/lib/trpc-provider"
import { SetForm } from "@/components/set/SetForm"
import { Header } from "@/components/layout/Header"
import { BottomNav } from "@/components/layout/BottomNav"
import Link from "next/link"
import { Button } from "@/components/ui/Button"

export default function EditSetPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const { data: set, isLoading } = api.sets.getById.useQuery({ id })
  const updateSet = api.sets.update.useMutation()
  const utils = api.useUtils()
  const canEdit = set?.canManage ?? false

  async function handleSubmit(data: {
    title: string
    description: string
    cards: { id?: string; term: string; definition: string; type: "vocabulary" | "grammar" }[]
  }) {
    if (!set) return
    setLoading(true)
    try {
      const updated = await updateSet.mutateAsync({
        id: set.id,
        title: data.title,
        description: data.description,
        cards: data.cards,
      })
      await utils.sets.getById.invalidate({ id: set.id })
      await utils.sets.list.invalidate()
      router.push(`/set/${set.id}`)
    } catch (e) {
      console.error("Save failed", e)
      setLoading(false)
    }
  }

  if (isLoading || !set) {
    return (
      <div className="flex min-h-screen-safe flex-col">
        <Header />
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-6 sm:px-6 md:px-8">
          <div className="h-8 w-48 animate-pulse rounded-lg bg-primary-100" />
        </main>
        <BottomNav />
      </div>
    )
  }

  if (!canEdit) {
    return (
      <div className="flex min-h-screen-safe flex-col">
        <Header />
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-6 sm:px-6 md:px-8">
          <h1 className="mb-4 font-display text-2xl font-bold text-slate-900"><T k="Edit Set" /></h1>
          <p className="mb-6 text-slate-500">
            You can&apos;t edit this set. Only the creator can make changes.
          </p>
          <Link href={`/set/${set.id}`}>
            <Button variant="secondary"><T k="Back to set" /></Button>
          </Link>
        </main>
        <BottomNav />
      </div>
    )
  }

  return (
    <div className="flex min-h-screen-safe flex-col">
      <Header />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-6 sm:px-6 md:px-8">
        <h1 className="mb-6 font-display text-2xl font-bold text-slate-900"><T k="Edit Set" /></h1>
        <SetForm
          initialTitle={set.title}
          initialDescription={set.description ?? ""}
          initialCards={set.cards.map((c) => ({
            id: c.id,
            term: c.term,
            definition: c.definition,
            type: c.type === "grammar" ? "grammar" : "vocabulary",
          }))}
          onSubmit={handleSubmit}
          submitLabel="Save Changes"
          loading={loading}
        />
      </main>
      <BottomNav />
    </div>
  )
}
