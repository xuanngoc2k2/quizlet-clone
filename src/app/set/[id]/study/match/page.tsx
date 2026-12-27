"use client"

import { T } from "@/lib/i18n"

import { useParams, useRouter, useSearchParams } from "next/navigation"
import { api } from "@/lib/trpc-provider"
import { useStudyCards } from "@/hooks/useStudyCards"
import { Header } from "@/components/layout/Header"
import { BottomNav } from "@/components/layout/BottomNav"
import { Button } from "@/components/ui/Button"
import { useCallback, useEffect, useRef, useState } from "react"
import { updateSetProgress } from "@/lib/local-storage"
import { matchedCardId } from "@/lib/match"
import { shuffleArray } from "@/lib/utils"
import { Sparkles, RotateCw, Clock } from "lucide-react"

type MatchCard = {
  id: string
  text: string
  type: "term" | "definition"
  pairId: string
}

function prepareCards(cards: { id: string; term: string; definition: string }[]) {
  const items: MatchCard[] = []
  const selected = shuffleArray(cards).slice(0, 6)
  selected.forEach((card) => {
    items.push({ id: `${card.id}-term`, text: card.term, type: "term", pairId: card.id })
    items.push({ id: `${card.id}-def`, text: card.definition, type: "definition", pairId: card.id })
  })
  return shuffleArray(items)
}

export default function MatchPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const searchParams = useSearchParams()
  const rememberedFilter = (searchParams.get("remembered") ?? "all") as "all" | "0" | "1" | "2" | "3"
  const { cards: cardItems, isLoading } = useStudyCards(id, rememberedFilter)
  const utils = api.useUtils()
  const practiceMutation = api.cardProgress.practice.useMutation({
    meta: { savesProgress: true },
    onSuccess: () => utils.cardProgress.getBySet.invalidate({ setId: id }),
  })
  const [gameCards, setGameCards] = useState<MatchCard[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [matchedIds, setMatchedIds] = useState<Set<string>>(new Set())
  const startTimeRef = useRef<number | null>(null)
  const [elapsed, setElapsed] = useState(0)

  useEffect(() => {
    if (cardItems.length > 0) {
      setGameCards(prepareCards(cardItems))
      startTimeRef.current = Date.now()
    }
  }, [cardItems])

  useEffect(() => {
    const interval = setInterval(() => {
      if (startTimeRef.current) {
        setElapsed(Math.floor((Date.now() - startTimeRef.current) / 1000))
      }
    }, 500)
    return () => clearInterval(interval)
  }, [])

  const isComplete = matchedIds.size === gameCards.length && gameCards.length > 0

  useEffect(() => {
    if (isComplete) {
      updateSetProgress(id, "match", {
        correct: matchedIds.size / 2,
        completedCards: [],
        timeSpent: elapsed,
        step: matchedIds.size / 2,
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isComplete])

  const handleSelect = useCallback((matchCard: MatchCard) => {
    if (matchedIds.has(matchCard.id)) return

    if (!selectedId) {
      setSelectedId(matchCard.id)
      return
    }

    const first = gameCards.find((c) => c.id === selectedId)
    if (!first) {
      setSelectedId(null)
      return
    }

    if (first.type !== matchCard.type) {
      const [term, definition] = first.type === "term" ? [first, matchCard] : [matchCard, first]
      const cardId = matchedCardId(cardItems, term.pairId, definition.pairId)
      if (cardId) {
        setMatchedIds((prev) => new Set([...Array.from(prev), first.id, matchCard.id]))
        practiceMutation.mutate({ setId: id, cardId, correct: true })
      } else {
        practiceMutation.mutate({ setId: id, cardId: first.pairId, correct: false })
      }
    }
    setSelectedId(null)
  }, [selectedId, gameCards, matchedIds, cardItems, id, practiceMutation])

  function handleRetry() {
    setGameCards(prepareCards(cardItems))
    setSelectedId(null)
    setMatchedIds(new Set())
    startTimeRef.current = Date.now()
    setElapsed(0)
  }

  return (
    <div className="flex min-h-screen-safe flex-col">
      <Header />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 md:px-8 pb-24 pt-6">
        <div className="mb-4 flex items-center justify-between text-sm font-medium">
          <span className="text-slate-500">Match terms &amp; definitions</span>
          <span className="flex items-center gap-1 text-slate-500">
            <Clock className="h-4 w-4" />
            {elapsed}s
          </span>
        </div>

        {isLoading && <p className="text-center text-slate-500">Đang tải…</p>}

        {isComplete ? (
          <div className="flex flex-col items-center justify-center py-16">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-500 to-emerald-500 shadow-lg">
              <Sparkles className="h-8 w-8 text-white" />
            </div>
            <h2 className="font-display text-2xl font-bold text-slate-900"><T k="Match Complete!" /></h2>
            <p className="mt-2 text-sm text-slate-500">
              <T k="Time:" />{" "}{Math.floor(elapsed / 60)}m {elapsed % 60}s
            </p>
            <p className="text-sm text-slate-500">{matchedIds.size / 2} pairs matched</p>
            <div className="mt-8 flex gap-3">
              <Button onClick={handleRetry} variant="secondary">
                <RotateCw className="h-4 w-4" />
                <T k="Play Again" />
              </Button>
              <Button onClick={() => router.push(`/set/${id}`)} variant="gradient">
                <T k="Back to Set" />
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {gameCards.map((card) => {
              const isSelected = selectedId === card.id
              const isMatched = matchedIds.has(card.id)
              let style = "border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm"
              if (isSelected) style = "border-primary-500 bg-primary-50 ring-2 ring-primary-500/20"
              if (isMatched) style = "border-emerald-300 bg-emerald-50 opacity-50"

              return (
                <button
                  key={card.id}
                  onClick={() => handleSelect(card)}
                  disabled={isMatched}
                  className={`flex min-h-[60px] items-center justify-center rounded-xl border p-3 text-center text-sm font-medium transition-all duration-200 ${style} touch-target`}
                >
                  {card.text}
                </button>
              )
            })}
          </div>
        )}
      </main>
      <BottomNav />
    </div>
  )
}
