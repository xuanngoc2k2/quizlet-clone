type Card = { id: string; term: string; definition: string }

const tidy = (text: string) => text.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim()

/**
 * Ghép một ô từ với một ô nghĩa. Trả về id thẻ được tính là đúng, hoặc null nếu sai.
 * Hai thẻ trùng nghĩa (hoặc trùng từ) có thể ghép chéo, vì người học không phân biệt được.
 */
export function matchedCardId(cards: Card[], termCardId: string, definitionCardId: string): string | null {
  if (termCardId === definitionCardId) return termCardId
  const a = cards.find((c) => c.id === termCardId)
  const b = cards.find((c) => c.id === definitionCardId)
  if (!a || !b) return null
  if (tidy(a.definition) === tidy(b.definition)) return a.id
  if (tidy(a.term) === tidy(b.term)) return b.id
  return null
}
