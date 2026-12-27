import { describe, expect, it, vi } from "vitest"
import { EPS_DISTRIBUTION } from "./eps-config"
import { asList, buildQuestion, isFormOf, parseEpsJSON, planSlots, type EpsCard } from "./eps-questions"
import { selectEpsTargets } from "./eps-selection"
import { generateEpsQuestions, type CallJSON } from "../server/lib/eps-generator"

// Log lý do loại câu chỉ dành cho lúc chạy thật.
vi.spyOn(console, "warn").mockImplementation(() => {})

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
            answerForm: x.term,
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

describe("câu điền chỗ trống với động từ", () => {
  const slot = { n: 1, card: { id: "v", term: "들어가다", definition: "đi vào" }, type: "cloze" as const, variant: 0 }
  const item = (answerForm: string, distractors: string[]) => ({
    n: 1,
    question: "사무실 안으로 ____ 주십시오.",
    answerForm,
    distractors,
    translation: "Xin hãy đi vào trong văn phòng.",
    wrongNotes: ["1", "2", "3"],
    explanation: "vì",
    difficulty: "easy",
  })

  it("loại câu để động từ nguyên dạng trước 주십시오", () => {
    expect(buildQuestion(slot, item("들어가다", ["나가다", "내려가다", "올라가다"]))).toBeNull()
  })

  it("nhận đáp án đã chia", () => {
    const q = buildQuestion(slot, item("들어가", ["나가", "내려가", "올라가"]))
    expect(q?.correctAnswer).toBe("들어가")
    expect(q?.targetTerm).toBe("들어가다")
  })

  it("không cho AI đổi sang từ khác hoặc để lẫn dạng từ điển", () => {
    expect(buildQuestion(slot, item("들어와", ["나가", "내려가", "올라가"]))).toBeNull()
    expect(buildQuestion(slot, item("들어가", ["나가다", "내려가", "올라가"]))).toBeNull()
  })

  it("nhận các dạng bất quy tắc", () => {
    const pairs = [["하다", "해"], ["돕다", "도와"], ["부르다", "불러"], ["모르다", "몰라"], ["듣다", "들어"], ["쓰다", "써"], ["가깝다", "가까워"], ["낫다", "나아"], ["일을 하다", "일을 해"]]
    for (const [term, form] of pairs) expect(isFormOf(term, form)).toBe(true)
  })
})

describe("đường lui khi AI không soạn được câu ngữ cảnh", () => {
  for (const n of [6, 40]) {
    it(`Set ${n} từ: vẫn đủ 30 câu, không trùng`, async () => {
      const ai = fakeAI()
      const noContext: CallJSON = async (prompt) => {
        const result = (await ai(prompt)) as { items?: { n: number; answerForm?: string; translation?: string }[] }
        if (!result.items) return result
        const items = JSON.parse(prompt.split("ITEMS: ")[1]) as { n: number; type: string }[]
        const hard = new Set(items.filter((x) => ["cloze", "situation", "sign"].includes(x.type)).map((x) => x.n))
        return { items: result.items.filter((x) => !hard.has(x.n)) }
      }
      const questions = await generateEpsQuestions(make(n), noContext)
      expect(questions.length).toBe(30)
      expect(new Set(questions.map((q) => q.question)).size).toBe(30)
    })
  }
})

describe("lỗi gặp khi chạy Gemini thật", () => {
  it("đọc được mảng trần và nhiều object thiếu ngoặc vuông", () => {
    for (const text of ['[{"n":1},{"n":2}]', '{"n":1},\n{"n":2}', '{"n":1}\n{"n":2},']) {
      expect(asList(parseEpsJSON(text), "items")).toEqual({ items: [{ n: 1 }, { n: 2 }] })
    }
  })

  it("loại phương án tiếng Hàn trong câu hỏi nghĩa", () => {
    const slot = { n: 1, card: { id: "v", term: "또한", definition: "hơn nữa" }, type: "meaning_ko_vi" as const, variant: 0 }
    const item = { n: 1, distractors: ["그렇지만", "그런데", "그래서"], wrongNotes: ["1", "2", "3"], explanation: "vì", difficulty: "easy" }
    expect(buildQuestion(slot, item)).toBeNull()
  })

  it("timeout ở hai vòng đầu vẫn tạo đủ đề và giữ nguyên tỷ lệ dạng câu", async () => {
    const ai = fakeAI()
    let calls = 0
    const flaky: CallJSON = async (prompt) => {
      if (calls++ < 6) throw new Error("TimeoutError")
      return ai(prompt)
    }
    const slots = make(40)
    const questions = await generateEpsQuestions(slots, flaky)
    expect(questions.map((q) => q.questionType)).toEqual(slots.map((s) => s.type))
  })
})

describe("bước kiểm đề", () => {
  const verifier = (correct: (n: number, i: number) => number[]): CallJSON => {
    const ai = fakeAI()
    return async (prompt) => {
      const result = (await ai(prompt)) as { results?: { n: number; correct: number[] }[] }
      if (!result.results) return result
      return { results: result.results.map((r) => ({ n: r.n, correct: correct(r.n, r.correct[0]!) })) }
    }
  }

  it("loại một câu một lần rồi sinh lại, không làm hỏng cả lô", async () => {
    let rejected = false
    const once = verifier((n, i) => (n === 1 && !rejected && (rejected = true) ? [] : [i]))
    const warn = vi.mocked(console.warn)
    warn.mockClear()
    expect((await generateEpsQuestions(make(40), once)).length).toBe(30)
    expect(warn.mock.calls.flat().join(" ")).not.toContain("lỗi cả lô")
  })

  it("câu hỏi nghĩa/hỏi từ không bị loại chỉ vì bước kiểm trả mảng rỗng", async () => {
    const slots = make(40)
    const template = new Set(slots.filter((s) => s.type === "meaning_ko_vi" || s.type === "word_vi_ko").map((s) => s.n))
    const questions = await generateEpsQuestions(slots, verifier((n, i) => (template.has(n) ? [] : [i])))
    expect(questions.map((q) => q.questionType)).toEqual(slots.map((s) => s.type))
  })
})

describe("lỗi còn lại trong log thật", () => {
  it("đọc được JSON thừa dấu phẩy", () => {
    expect(parseEpsJSON('{"items":[{"n":1,"wrongNotes":["a","b",],},]}')).toEqual({ items: [{ n: 1, wrongNotes: ["a", "b"] }] })
  })

  it("thẻ có nhiều cách nói", () => {
    expect(isFormOf("값/가격", "가격")).toBe(true)
    expect(isFormOf("포장하다 / 싸다", "싸")).toBe(true)
    expect(isFormOf("값/가격", "무게")).toBe(false)
  })
})
