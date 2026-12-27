"use client"

import { useEffect, useMemo, useState } from "react"
import { api } from "@/lib/trpc-provider"
import { filterCardsByRemembered } from "@/lib/local-storage"
import type { RememberedFilter } from "@/types"

/**
 * Bộ thẻ của một lượt học. Danh sách được chốt một lần, sau khi tiến độ mới nhất đã tải xong,
 * nên trả lời trong lúc học không làm bộ thẻ bị lọc lại hay xáo lại.
 */
export function useStudyCards(setId: string, filter: RememberedFilter) {
  const setQuery = api.sets.getById.useQuery({ id: setId })
  const progressQuery = api.cardProgress.getBySet.useQuery({ setId })
  const [snapshot, setSnapshot] = useState<{ key: string; ids: Set<string> } | null>(null)

  const key = `${setId}:${filter}`
  const cards = setQuery.data?.cards
  // Bộ lọc cần tiến độ tải lại sau khi mở trang, không dùng bản cũ trong cache.
  const fresh = progressQuery.isFetchedAfterMount ? progressQuery.data : undefined

  useEffect(() => {
    const progress = filter === "all" ? {} : fresh
    if (!cards || !progress || snapshot?.key === key) return
    setSnapshot({ key, ids: new Set(filterCardsByRemembered(cards, progress, filter).map((c) => c.id)) })
  }, [cards, fresh, filter, key, snapshot?.key])

  const ready = snapshot?.key === key
  const studyCards = useMemo(
    () => (ready ? (cards ?? []).filter((c) => snapshot.ids.has(c.id)) : []),
    [ready, cards, snapshot],
  )

  return {
    set: setQuery.data,
    cards: studyCards,
    isLoading: !ready && !setQuery.isError && !(filter !== "all" && progressQuery.isError),
  }
}
