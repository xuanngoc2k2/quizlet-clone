import { describe, expect, it } from "vitest"
import { EPS_DISTRIBUTION } from "./eps-config"
import { planSlots, type EpsCard } from "./eps-questions"
import { selectEpsTargets } from "./eps-selection"
import { generateEpsQuestions, type CallJSON } from "../server/lib/eps-generator"

const make = (n: number) => {
  const cards: EpsCard[] = Array.from({ length: n }, (_, i) => ({ id: `v${i}`, term: `단어${i}끝`, definition: `nghĩa ${i}.` }))
  return planSlots(selectEpsTargets(cards.map((c) => c.id), []).targetCardIds, new Map(cards.map((c) => [c.id, c])))
}

/** AI giả: đọc prompt, trả câu hợp lệ. `broken(n)` làm hỏng câu n. */
function fakeAI(broken: (n: number) => boolean = () => false, twoCorrect = false): CallJSON {
  const answers = new Map<number, string>()
  return async (prompt) => {
    if (prompt.includes("ITEMS: ")) {
      const items = JSON.parse(prompt.split("ITEMS: ")[1]) as { n: number; type: string; term: string; meaning: string }[]
      return {
        items: items.map((x) => {
          answers.set(x.n, x.type === "meaning_ko_vi" ? x.meaning : x.term)
          return {
            n: x.n,
            question: `문장 ${x.n} ____`,
            translation: "dịch",
            distractors: broken(x.n) ? ["a"] : ["a", "b", "c"],
            wrongNotes: ["1", "2", "3"],
            explanation: "vì",
            difficulty: "easy",
          }
        }),
      }
    }
    const items = JSON.parse(prompt.split("CÂU HỎI: ")[1]) as { n: number; options: string[] }[]
    return {
      results: items.map((q) => {
        const i = q.options.indexOf(answers.get(q.n)!)
        return { n: q.n, correct: twoCorrect ? [i, (i + 1) % 4] : [i] }
      }),
    }
  }
}

describe("sinh đề EPS", () => {
  for (const n of [6, 40, 100]) {
    it(`Set ${n} từ: đủ 30 câu, 4 phương án, đúng từ mục tiêu, không trùng câu`, async () => {
      const slots = make(n)
      for (const [type, count] of Object.entries(EPS_DISTRIBUTION)) {
        expect(slots.filter((s) => s.type === type).length).toBe(count)
      }
      const questions = await generateEpsQuestions(slots, fakeAI())
      expect(questions.length).toBe(30)
      expect(new Set(questions.map((q) => q.question)).size).toBe(30)
      questions.forEach((q, i) => {
        expect(q.targetVocabularyId).toBe(slots[i].card.id)
        expect(new Set(q.options).size).toBe(4)
        expect(q.options).toContain(q.correctAnswer)
      })
    })
  }

  it("sinh lại câu lỗi", async () => {
    let failed = false
    const once = (n: number) => n === 3 && !failed && (failed = true)
    expect((await generateEpsQuestions(make(40), fakeAI(once))).length).toBe(30)
  })

  it("không trả đề thiếu câu", async () => {
    await expect(generateEpsQuestions(make(40), fakeAI((n) => n === 3))).rejects.toThrow()
  })

  it("loại câu có hai đáp án đúng", async () => {
    await expect(generateEpsQuestions(make(40), fakeAI(undefined, true))).rejects.toThrow()
  })
})
