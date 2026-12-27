import { z } from "zod"
import { EPS_BATCH_SIZE, EPS_DEADLINE_MS, EPS_MAX_ROUNDS, EPS_QUESTION_COUNT } from "@/lib/eps-config"
import { asList, buildQuestion, fallbackSlot, generationPrompt, normalize, verifyPrompt, type EpsQuestion, type EpsSlot } from "@/lib/eps-questions"

export type CallJSON = (prompt: string) => Promise<unknown>

const itemsSchema = z.object({ items: z.array(z.object({ n: z.number() }).passthrough()) })
const verifySchema = z.object({ results: z.array(z.object({ n: z.number(), correct: z.array(z.number()) })) })

export async function generateEpsQuestions(slots: EpsSlot[], callJSON: CallJSON): Promise<EpsQuestion[]> {
  if (slots.length !== EPS_QUESTION_COUNT) throw new Error("Kế hoạch đề không đủ câu.")
  const done = new Map<number, EpsQuestion>()
  const seen = new Set<string>()
  const deadline = Date.now() + EPS_DEADLINE_MS
  let pending = slots
  // Chỉ đếm lần AI soạn câu không đạt; lỗi mạng/timeout không làm đổi dạng câu.
  const fails = new Map<number, number>()

  for (let round = 0; round < EPS_MAX_ROUNDS && pending.length && Date.now() < deadline; round++) {
    const batches: EpsSlot[][] = []
    for (let i = 0; i < pending.length; i += EPS_BATCH_SIZE) batches.push(pending.slice(i, i + EPS_BATCH_SIZE))
    const avoid = [...done.values()].map((q) => q.question)
    const rejected: Record<string, unknown>[] = []
    const reject = (slot: EpsSlot, reason: string, detail?: unknown) =>
      rejected.push({ n: slot.n, term: slot.card.term, type: slot.type, reason, detail })
    const fail = (slot: EpsSlot, reason: string, detail?: unknown) => {
      fails.set(slot.n, (fails.get(slot.n) ?? 0) + 1)
      reject(slot, reason, detail)
    }

    await Promise.all(
      batches.map(async (batch) => {
        try {
          const { items } = itemsSchema.parse(asList(await callJSON(generationPrompt(batch, avoid)), "items"))
          const built = batch.flatMap((slot) => {
            const item = items.find((x) => x.n === slot.n)
            const q = buildQuestion(slot, item)
            if (!q) fail(slot, item ? "sai định dạng hoặc ngữ pháp" : "AI bỏ sót câu", item)
            return q ? [q] : []
          })
          if (!built.length) return
          const { results } = verifySchema.parse(asList(await callJSON(verifyPrompt(built)), "results"))
          for (const q of built) {
            const correct = results.find((r) => r.n === q.questionNumber)?.correct
            // Dạng hỏi nghĩa/hỏi từ: đáp án lấy từ thẻ, nên chỉ loại khi có phương án KHÁC cũng đúng.
            // Câu ngữ cảnh do AI viết thì phải được xác nhận đúng một đáp án.
            const template = q.questionType === "meaning_ko_vi" || q.questionType === "word_vi_ko"
            const unique =
              !!correct &&
              (template || correct.length === 1) &&
              correct.every((i) => q.options[i] === q.correctAnswer)
            const key = normalize(q.question)
            if (unique && !seen.has(key)) {
              seen.add(key)
              done.set(q.questionNumber, q)
            } else {
              const slot = batch.find((s) => s.n === q.questionNumber)!
              ;(unique ? reject : fail)(slot, unique ? "trùng câu" : "bước kiểm đề loại", { question: q.question, options: q.options, correct })
            }
          }
        } catch (error) {
          batch.forEach((slot) => reject(slot, "lỗi cả lô", String(error).slice(0, 300)))
          // Batch lỗi (timeout, JSON hỏng): các câu này được sinh lại ở vòng sau.
        }
      }),
    )

    if (rejected.length) console.warn(`EPS vòng ${round + 1} loại:`, JSON.stringify(rejected))

    // Dạng biển báo / điền chỗ trống không hợp với mọi từ: đổi sang dạng dễ hơn sau mỗi lần không đạt,
    // cuối cùng là dạng hỏi nghĩa/hỏi từ để không hỏng cả đề vì vài câu khó.
    const taken = new Set(seen)
    pending = pending
      .filter((s) => !done.has(s.n))
      .map((s) => {
        const count = fails.get(s.n) ?? 0
        if (count >= 3) return fallbackSlot(s, taken)
        if (s.type === "sign" && count >= 1) return { ...s, type: "cloze" }
        if (s.type === "cloze" && count >= 2) return { ...s, type: "situation" }
        return s
      })
  }

  if (done.size !== EPS_QUESTION_COUNT) {
    throw new Error(`Chỉ tạo được ${done.size}/${EPS_QUESTION_COUNT} câu đạt yêu cầu.`)
  }
  return slots.map((s) => done.get(s.n)!)
}
