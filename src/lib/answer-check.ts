// "hòa" và "hoà" là cùng một chữ, chỉ khác kiểu đặt dấu của bộ gõ.
const TONE_STYLES: [string, string][] = [
  ["òa", "oà"], ["óa", "oá"], ["ỏa", "oả"], ["õa", "oã"], ["ọa", "oạ"],
  ["òe", "oè"], ["óe", "oé"], ["ỏe", "oẻ"], ["õe", "oẽ"], ["ọe", "oẹ"],
  ["ùy", "uỳ"], ["úy", "uý"], ["ủy", "uỷ"], ["ũy", "uỹ"], ["ụy", "uỵ"],
]

function normalize(text: string): string {
  const base = text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[.!?…"“”‘’']/g, "")
    .replace(/\s+/g, " ")
    .trim()
  return TONE_STYLES.reduce((s, [from, to]) => s.replaceAll(from, to), base)
}

const splitMeanings = (text: string) => text.split(/[,;/]/).map(normalize).filter(Boolean)

/** Các cách trả lời được chấp nhận: từng nghĩa, có hoặc không kèm phần trong ngoặc. */
function acceptedMeanings(definition: string): Set<string> {
  const withoutNotes = definition.replace(/[(（][^)）]*[)）]/g, " ")
  const withNotes = definition.replace(/[()（）]/g, " ")
  return new Set([normalize(definition), normalize(withoutNotes), ...splitMeanings(withoutNotes), ...splitMeanings(withNotes)])
}

/** Đúng khi gõ cả nghĩa, hoặc một hay nhiều nghĩa trong số đó. Dấu tiếng Việt phải đúng. */
export function isDefinitionCorrect(userAnswer: string, definition: string): boolean {
  const accepted = acceptedMeanings(definition)
  if (accepted.has(normalize(userAnswer))) return true
  const parts = splitMeanings(userAnswer)
  return parts.length > 0 && parts.every((part) => accepted.has(part))
}

const tidyTerm = (text: string) =>
  text.normalize("NFC").toLowerCase().replace(/[.!?…]/g, "").replace(/\s+/g, " ").trim()

/**
 * Các cách viết của một từ trên thẻ: "값/가격" là 값 hoặc 가격, "걷다 (길)" là 걷다.
 * Mẫu ngữ pháp ("-아/어서") không tách ở dấu "/".
 */
export function termVariants(term: string): string[] {
  const forms = [term, term.replace(/[(（][^)）]*[)）]/g, " ")]
  const isPattern = /[-~]/.test(term)
  const parts = isPattern ? forms : forms.flatMap((f) => [f, ...f.split("/")])
  return [...new Set(parts.map(tidyTerm).filter(Boolean))]
}

/** Đúng khi gõ một (hoặc nhiều, ngăn bởi "/") cách viết của từ trên thẻ. */
export function isTermCorrect(userAnswer: string, term: string): boolean {
  const accepted = new Set(termVariants(term))
  const answer = tidyTerm(userAnswer)
  if (accepted.has(answer)) return true
  const parts = answer.split("/").map(tidyTerm)
  return parts.length > 1 && parts.every((part) => accepted.has(part))
}
