import { describe, it, expect } from "vitest"
import { localDate } from "./local-date"

describe("localDate", () => {
  const now = new Date("2026-12-26T23:30:00Z") // 06:30 ngày 27 ở Việt Nam

  it("dùng ngày địa phương thay vì ngày UTC", () => {
    expect(localDate(-420, 0, now)).toBe("2026-12-27")
    expect(localDate(-420, 1, now)).toBe("2026-12-26")
    expect(localDate(0, 0, now)).toBe("2026-12-26")
  })
})
