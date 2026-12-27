"use client"

import { T } from "@/lib/i18n"

import Link from "next/link"
import { useParams } from "next/navigation"
import { api } from "@/lib/trpc-provider"
import { Header } from "@/components/layout/Header"
import { BottomNav } from "@/components/layout/BottomNav"
import { Button } from "@/components/ui/Button"
import { Modal } from "@/components/ui/Modal"
import { MathText } from "@/components/ui/MathText"
import { SpeakerButton } from "@/components/ui/SpeakerButton"
import { SentenceChecker } from "@/components/ui/SentenceChecker"
import { WordPractice } from "@/components/ui/WordPractice"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { GraduationCap, PenLine, Trash2, BookMarked } from "lucide-react"

export default function ViewSetPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { data: set, isLoading, error } = api.sets.getById.useQuery({ id })
  const deleteSet = api.sets.delete.useMutation()
  const [showDelete, setShowDelete] = useState(false)
  const canEdit = set?.canManage ?? false

  async function handleDelete() {
    await deleteSet.mutateAsync({ id })
    router.push("/")
  }

  if (isLoading) {
    return (
      <div className="flex min-h-screen-safe flex-col">
        <Header />
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 md:px-8 pb-24 pt-6">
          <div className="h-8 w-48 animate-pulse rounded-lg bg-slate-200" />
          <div className="mt-2 h-4 w-32 animate-pulse rounded bg-slate-200" />
          <div className="mt-6 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        </main>
        <BottomNav />
      </div>
    )
  }

  if (error || !set) {
    return (
      <div className="flex min-h-screen-safe flex-col">
        <Header />
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 md:px-8 pb-24 pt-6">
          <p className="text-slate-500"><T k="Set not found" /></p>
        </main>
        <BottomNav />
      </div>
    )
  }

  return (
    <div className="flex min-h-screen-safe flex-col">
      <Header />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 md:px-8 pb-24 pt-6">
        <div className="mb-8 overflow-hidden rounded-2xl bg-gradient-to-br from-primary-600 to-primary-500 p-6 text-white shadow-lg">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-primary-100" />
            <span className="text-sm font-medium text-primary-100">
              {set.cards.length} {set.cards.length === 1 ? "card" : <T k="cards" />}
            </span>
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold">{set.title}</h1>
          {set.description && (
            <p className="mt-1 text-sm text-primary-100">{set.description}</p>
          )}
        </div>

        <div className="mb-6 flex flex-wrap gap-3">
          <Link href={`/set/${id}/study`}>
            <Button variant="gradient" size="lg">
              <GraduationCap className="h-4 w-4" />
              <T k="Study" />
            </Button>
          </Link>
          <Link href={`/test?mode=set&setId=${id}`}>
            <Button variant="primary">
              <BookMarked className="h-4 w-4" />
              Set Test
            </Button>
          </Link>
          <Link href={`/set/${id}/eps`}>
            <Button variant="secondary">
              <BookMarked className="h-4 w-4" />
              EPS Test
            </Button>
          </Link>
          {canEdit && (
            <>
              <Link href={`/set/${id}/edit`}>
                <Button variant="secondary">
                  <PenLine className="h-4 w-4" />
                  <T k="Edit" />
                </Button>
              </Link>
              <Button variant="danger" onClick={() => setShowDelete(true)}>
                <Trash2 className="h-4 w-4" />
                <T k="Delete" />
              </Button>
            </>
          )}
        </div>

        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500"><T k="Cards" /></h2>
        <div className="flex flex-col gap-2">
          {set.cards.map((card, i) => {
            const isGrammar = card.type === "grammar"
            return (
              <div
                key={card.id}
                className={`flex items-center gap-3 rounded-xl border p-4 shadow-sm transition-all hover:shadow-md ${
                  isGrammar
                    ? "border-amber-200 bg-amber-50/40"
                    : "border-slate-200 bg-white"
                }`}
              >
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                  isGrammar
                    ? "bg-amber-200 text-amber-700"
                    : "bg-slate-100 text-primary-600"
                }`}>
                  {i + 1}
                </span>
                <div className="flex flex-1 flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex flex-1 items-center gap-2 font-medium text-slate-900 whitespace-pre-wrap">
                      <SpeakerButton text={card.term} lang="ko-KR" />
                      <MathText text={card.term} />
                    </span>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                      isGrammar
                        ? "bg-amber-200/60 text-amber-700"
                        : "bg-indigo-100 text-indigo-600"
                    }`}>
                      {isGrammar ? <T k="Grammar" /> : <T k="Vocab" />}
                    </span>
                  </div>
                  <span className="text-primary-600 whitespace-pre-wrap"><MathText text={card.definition} /></span>
                </div>
              </div>
            )
          })}
        </div>

        <div className="mt-8 space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500"><T k="Writing Practice" /></h2>
          {set.cards.map((card) => (
            <WordPractice key={card.id} term={card.term} definition={card.definition} />
          ))}
        </div>

        <div className="mt-6">
          <SentenceChecker />
        </div>
      </main>
      <BottomNav />

      <Modal open={showDelete} onClose={() => setShowDelete(false)} title="Delete Set?">
        <p className="mb-4 text-sm text-slate-500">
          This will permanently delete &quot;{set.title}&quot; and all {set.cards.length} cards.
        </p>
        <div className="flex gap-3">
          <Button variant="secondary" className="flex-1" onClick={() => setShowDelete(false)}>
            <T k="Cancel" />
          </Button>
          <Button variant="danger" className="flex-1" onClick={handleDelete} loading={deleteSet.isLoading}>
            <Trash2 className="h-4 w-4" />
            <T k="Delete" />
          </Button>
        </div>
      </Modal>
    </div>
  )
}
