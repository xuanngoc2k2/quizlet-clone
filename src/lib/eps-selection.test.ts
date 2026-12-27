import { describe, expect, it } from "vitest"
import { selectEpsTargets, type EpsSelection } from "./eps-selection"

const words = (n: number) => Array.from({ length: n }, (_, i) => `v${i}`)

function run(ids: string[], rounds: number, history: EpsSelection[] = []) {
  for (let i = 0; i < rounds; i++) history.push(selectEpsTargets(ids, history))
  return history
}

function spread(ids: string[], history: EpsSelection[]) {
  const counts = ids.map((id) => history.flatMap((t) => t.targetCardIds).filter((x) => x === id).length)
  return Math.max(...counts) - Math.min(...counts)
}

describe("selectEpsTargets", () => {
  for (const n of [100, 60, 40, 30, 20, 9, 6]) {
    it(`Set ${n} từ: 10 đề liên tiếp công bằng`, () => {
      const ids = words(n)
      const history = run(ids, 10)
      history.forEach((test, k) => {
        expect(test.targetCardIds.length).toBe(30)
        expect(new Set(test.targetCardIds).size).toBe(Math.min(n, 30))
        const previous = new Set(history[k - 1]?.targetCardIds ?? [])
        const repeated = new Set(test.targetCardIds.filter((id) => previous.has(id))).size
        const unavoidable = k === 0 ? 0 : n < 30 ? n : Math.max(0, 60 - n)
        expect(repeated).toBe(unavoidable)
        expect(test.forcedRepeats).toBe(unavoidable)
      })
      expect(spread(ids, history) <= 1).toBe(true)
    })
  }

  it("từ chối Set dưới 6 từ", () => {
    expect(() => selectEpsTargets(words(5), [])).toThrow()
  })

  it("từ thêm sau được hỏi ngay nhưng không bị hỏi dồn", () => {
    const history = run(words(60), 8)
    const ids = [...words(60), "new"]
    run(ids, 1, history)
    expect(history.at(-1)!.targetCardIds).toContain("new")
    expect(history.at(-1)!.priorCounts.new).toBe(4)
    run(ids, 1, history)
    expect(history.at(-1)!.targetCardIds.includes("new")).toBe(false)
  })

  it("bỏ qua từ đã xóa", () => {
    const history = run(words(80), 3)
    const next = selectEpsTargets(words(50), history)
    expect(next.targetCardIds.every((id) => words(50).includes(id))).toBe(true)
  })
})
