import { describe, expect, it } from "vitest"
import { matchedCardId } from "./match"

const cards = [
  { id: "a", term: "값", definition: "giá" },
  { id: "b", term: "가격", definition: "Giá " },
  { id: "c", term: "배", definition: "quả lê" },
  { id: "d", term: "배", definition: "con thuyền" },
]

describe("ghép cặp", () => {
  it("đúng khi cùng thẻ", () => expect(matchedCardId(cards, "a", "a")).toBe("a"))
  it("trùng nghĩa: tính cho thẻ của từ đã chọn", () => expect(matchedCardId(cards, "a", "b")).toBe("a"))
  it("trùng từ: tính cho thẻ của nghĩa đã chọn", () => expect(matchedCardId(cards, "c", "d")).toBe("d"))
  it("khác cả từ lẫn nghĩa là sai", () => expect(matchedCardId(cards, "a", "c")).toBeNull())
})
