import { termVariants } from "./answer-check"
import { isFormOf } from "./eps-questions"

export type Example = { sentence: string; translation: string; grammar_notes: string; target?: string }
export type Cloze = { sentence: string; answer: string; example: Example }

const BLANK = "[_______]"

/**
 * Chọn câu ví dụ che được từ cần điền. Trả null nếu không câu nào che được,
 * để không bao giờ hiện một câu còn nguyên đáp án.
 */
export function buildCloze(term: string, examples: Example[]): Cloze | null {
  const variants = termVariants(term).sort((a, b) => b.length - a.length)
  for (const example of examples) {
    const sentence = example.sentence.normalize("NFC")
    // target là dạng đã chia do AI ghi lại; kiểm tra nó đúng là của từ này.
    const target = example.target?.normalize("NFC").trim()
    const conjugated = target && variants.some((v) => isFormOf(v, target)) ? target : undefined
    const found = [conjugated, ...variants].find((v) => v && sentence.includes(v))
    if (found) return { sentence: sentence.split(found).join(BLANK), answer: found, example }
  }
  return null
}
