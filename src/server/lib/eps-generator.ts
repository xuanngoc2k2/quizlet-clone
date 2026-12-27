import { z } from "zod"
import { EPS_BATCH_SIZE, EPS_DEADLINE_MS, EPS_MAX_ROUNDS, EPS_QUESTION_COUNT } from "@/lib/eps-config"
import { buildQuestion, generationPrompt, normalize, verifyPrompt, type EpsQuestion, type EpsSlot } from "@/lib/eps-questions"

export type CallJSON = (prompt: string) => Promise<unknown>

const itemsSchema = z.object({ items: z.array(z.object({ n: z.number() }).passthrough()) })
const verifySchema = z.object({ results: z.array(z.object({ n: z.number(), correct: z.array(z.number()) })) })

export async function generateEpsQuestions(slots: EpsSlot[], callJSON: CallJSON): Promise<EpsQuestion[]> {
  if (slots.length !== EPS_QUESTION_COUNT) throw new Error("Kế hoạch đề không đủ câu.")
  const done = new Map<number, EpsQuestion>()
  const seen = new Set<string>()
  const deadline = Date.now() + EPS_DEADLINE_MS
  let pending = slots

  for (let round = 0; round < EPS_MAX_ROUNDS && pending.length && Date.now() < deadline; round++) {
    const batches: EpsSlot[][] = []
    for (let i = 0; i < pending.length; i += EPS_BATCH_SIZE) batches.push(pending.slice(i, i + EPS_BATCH_SIZE))
    const avoid = [...done.values()].map((q) => q.question)

    await Promise.all(
      batches.map(async (batch) => {
        try {
          const { items } = itemsSchema.parse(await callJSON(generationPrompt(batch, avoid)))
          const built = batch.flatMap((slot) => {
            const q = buildQuestion(slot, items.find((x) => x.n === slot.n))
            return q ? [q] : []
          })
          if (!built.length) return
          const { results } = verifySchema.parse(await callJSON(verifyPrompt(built)))
          for (const q of built) {
            const correct = results.find((r) => r.n === q.questionNumber)?.correct
            const unique = correct?.length === 1 && q.options[correct[0]] === q.correctAnswer
            const key = normalize(q.question)
            if (unique && !seen.has(key)) {
              seen.add(key)
              done.set(q.questionNumber, q)
            }
          }
        } catch {
          // Batch lỗi (timeout, JSON hỏng): các câu này được sinh lại ở vòng sau.
        }
      }),
    )

    // Dạng biển báo / điền chỗ trống không hợp với mọi từ, nên đổi dạng dễ hơn khi thất bại.
    pending = pending
      .filter((s) => !done.has(s.n))
      .map((s) => ({
        ...s,
        type: s.type === "sign" ? "cloze" : s.type === "cloze" && round > 0 ? "situation" : s.type,
      }))
  }

  if (done.size !== EPS_QUESTION_COUNT) {
    throw new Error(`Chỉ tạo được ${done.size}/${EPS_QUESTION_COUNT} câu đạt yêu cầu.`)
  }
  return slots.map((s) => done.get(s.n)!)
}
