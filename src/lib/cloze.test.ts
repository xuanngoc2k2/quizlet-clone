import { describe, expect, it } from "vitest"
import { isTermCorrect } from "./answer-check"
import { buildCloze } from "./cloze"

const example = (sentence: string, target?: string) => ({ sentence, target, translation: "dịch", grammar_notes: "" })

describe("gõ từ tiếng Hàn", () => {
  it.each([["값", "값/가격"], ["가격", "값/가격"], ["값/가격", "값/가격"], ["싸다", "포장하다 / 싸다"], ["걷다", "걷다 (길)"], ["가격".normalize("NFD"), "가격"]])(
    "nhận %s cho %s",
    (answer, term) => expect(isTermCorrect(answer, term)).toBe(true),
  )

  it.each([["가", "가격"], ["어서", "-아/어서"], ["", "값/가격"], ["값/무게", "값/가격"]])("không nhận %s cho %s", (answer, term) =>
    expect(isTermCorrect(answer, term)).toBe(false),
  )
})

describe("câu điền từ", () => {
  it("che dạng đã chia", () => {
    expect(buildCloze("가다", [example("학교에 갔어요.", "갔어요")])).toMatchObject({ sentence: "학교에 [_______].", answer: "갔어요" })
  })

  it("không che được thì bỏ, không để lộ đáp án", () => {
    expect(buildCloze("가다", [example("학교에 갔어요.")])).toBeNull()
    expect(buildCloze("가다", [example("학교에 갔어요.", "학교")])).toBeNull()
  })

  it("dùng câu ví dụ kế tiếp nếu câu đầu không che được", () => {
    expect(buildCloze("값/가격", [example("비싸요."), example("가격이 비싸요.")])?.sentence).toBe("[_______]이 비싸요.")
  })

  it("từ có ngoặc không làm hỏng việc che", () => {
    expect(buildCloze("걷다 (길)", [example("걷다 보면 보여요.")])?.answer).toBe("걷다")
  })
})
