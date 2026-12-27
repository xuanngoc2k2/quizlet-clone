import { EPS_MIN_WORDS, EPS_QUESTION_COUNT } from "./eps-config"

/** Một đề đã tạo, truyền vào theo thứ tự cũ → mới. */
export type EpsPastTest = {
  targetCardIds: string[]
  /** Số lần xuất hiện của MỌI từ trong Set tại thời điểm tạo đề đó. */
  priorCounts: Record<string, number>
}

export type EpsSelection = {
  targetCardIds: string[]
  priorCounts: Record<string, number>
  forcedRepeats: number
}

export function shuffle<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/**
 * Dựng lại số lần xuất hiện từ lịch sử. Từ được thêm vào Set sau này bắt đầu
 * ở mức thấp nhất hiện tại để không bị hỏi dồn cho "kịp" các từ cũ.
 */
function replay(ids: string[], history: EpsPastTest[]) {
  const current = new Set(ids)
  const counts = new Map<string, number>()
  const lastSeen = new Map<string, number>()
  const floor = () => {
    let min = Infinity
    counts.forEach((value, id) => {
      if (current.has(id)) min = Math.min(min, value)
    })
    return Number.isFinite(min) ? min : 0
  }
  const register = (candidates: string[]) => {
    const base = floor()
    for (const id of candidates) if (!counts.has(id)) counts.set(id, base)
  }

  history.forEach((test, index) => {
    register(Object.keys(test.priorCounts))
    for (const id of test.targetCardIds) {
      counts.set(id, (counts.get(id) ?? 0) + 1)
      lastSeen.set(id, index)
    }
  })
  register(ids)
  return { counts, lastSeen }
}

export function selectEpsTargets(
  vocabularyIds: string[],
  history: EpsPastTest[],
  rng: () => number = Math.random,
): EpsSelection {
  const ids = [...new Set(vocabularyIds)]
  if (ids.length < EPS_MIN_WORDS) {
    throw new Error(`Set cần ít nhất ${EPS_MIN_WORDS} từ vựng để tạo đề EPS.`)
  }

  const { counts, lastSeen } = replay(ids, history)
  const previous = new Set(history.at(-1)?.targetCardIds ?? [])
  const count = (id: string) => counts.get(id) ?? 0
  const seenAt = (id: string) => lastSeen.get(id) ?? -1
  const enough = ids.length >= EPS_QUESTION_COUNT

  // Xáo trộn trước, sort ổn định sau: hòa điểm thì ngẫu nhiên, không theo thứ tự card.
  const ranked = shuffle(ids, rng).sort(
    (a, b) =>
      (enough ? Number(previous.has(a)) - Number(previous.has(b)) : 0) ||
      count(a) - count(b) ||
      seenAt(a) - seenAt(b),
  )

  let targetCardIds: string[]
  if (enough) {
    targetCardIds = shuffle(ranked.slice(0, EPS_QUESTION_COUNT), rng)
  } else {
    const rounds = Math.floor(EPS_QUESTION_COUNT / ids.length)
    targetCardIds = [
      ...Array.from({ length: rounds }, () => shuffle(ids, rng)).flat(),
      ...shuffle(ranked.slice(0, EPS_QUESTION_COUNT % ids.length), rng),
    ]
  }

  return {
    targetCardIds,
    priorCounts: Object.fromEntries(ids.map((id) => [id, count(id)])),
    forcedRepeats: new Set(targetCardIds.filter((id) => previous.has(id))).size,
  }
}
