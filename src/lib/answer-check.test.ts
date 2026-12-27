import { describe, expect, it } from "vitest"
import { isDefinitionCorrect } from "./answer-check"

describe("chấm nghĩa ở chế độ Learn", () => {
  it.each([
    ["ăn", "ăn"],
    ["  Ăn. ", "ăn"],
    ["mua bán", "giao dịch, mua bán"],
    ["mua bán, giao dịch", "giao dịch, mua bán"],
    ["nước lọc", "nước suối / nước lọc"],
    ["chạy", "chạy (bộ)"],
    ["chạy bộ", "chạy (bộ)"],
    ["hòa bình", "hoà bình"],
    ["ăn".normalize("NFD"), "ăn"],
  ])("nhận %s cho %s", (answer, definition) => {
    expect(isDefinitionCorrect(answer, definition)).toBe(true)
  })

  it.each([
    ["n", "ăn"],
    ["an", "ăn"],
    ["không ăn", "ăn"],
    ["a", "màu xanh lá"],
    ["xanh", "màu xanh lá"],
    ["mua", "giao dịch, mua bán"],
    ["mua bán, ăn", "giao dịch, mua bán"],
    ["", "ăn"],
    [",", "ăn"],
  ])("không nhận %s cho %s", (answer, definition) => {
    expect(isDefinitionCorrect(answer, definition)).toBe(false)
  })
})
