import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

// Chỉ chạy khi có TEST_DATABASE_URL (database RIÊNG cho test, đã migrate).
const url = vi.hoisted(() => {
  const value = process.env.TEST_DATABASE_URL
  if (value) process.env.DATABASE_URL = value
  return value
})

vi.mock("@/lib/auth", () => ({ auth: async () => null, ADMIN_EMAIL: "" }))
vi.mock("./lib/gemini", () => {
  const answers = new Map<number, string>()
  return {
    callGeminiJSON: async (prompt: string) => {
      if (prompt.includes("ITEMS: ")) {
        const items = JSON.parse(prompt.split("ITEMS: ")[1]) as { n: number; type: string; term: string; meaning: string }[]
        return {
          items: items.map((x) => {
            answers.set(x.n, x.type === "meaning_ko_vi" ? x.meaning : x.term)
            return {
              n: x.n,
              question: `문장 ${x.n} ____`,
              translation: "dịch",
              distractors: ["a", "b", "c"],
              wrongNotes: ["1", "2", "3"],
              explanation: "vì",
              difficulty: "easy",
            }
          }),
        }
      }
      const items = JSON.parse(prompt.split("CÂU HỎI: ")[1]) as { n: number; options: string[] }[]
      return { results: items.map((q) => ({ n: q.n, correct: [q.options.indexOf(answers.get(q.n)!)] })) }
    },
  }
})

describe.skipIf(!url)("EPS trên Postgres thật", () => {
  const run = `eps-it-${Date.now()}`
  const userId = `${run}-a`
  const otherId = `${run}-b`
  let setId = ""

  async function caller(id: string) {
    const { epsTestRouter } = await import("./routers/eps-test")
    const { prisma } = await import("./db")
    const ctx = { prisma, deviceId: run, tzOffset: 0, session: {}, userId: id, user: { id, role: "USER", email: null, canUseAI: true } }
    return epsTestRouter.createCaller(ctx as never)
  }

  beforeAll(async () => {
    const { prisma } = await import("./db")
    await prisma.user.createMany({ data: [{ id: userId }, { id: otherId }] })
    const cards = Array.from({ length: 80 }, (_, i) => ({ term: `단어${i}끝`, definition: `nghĩa ${i}.`, order: i }))
    const set = await prisma.flashcardSet.create({ data: { title: run, userId, cards: { create: cards } } })
    setId = set.id
  }, 30_000)

  afterAll(async () => {
    const { prisma } = await import("./db")
    await prisma.user.deleteMany({ where: { id: { in: [userId, otherId] } } })
    await prisma.flashcardSet.deleteMany({ where: { title: run } })
    await prisma.$disconnect()
  })

  it("hai yêu cầu đồng thời không trùng từ", async () => {
    const api = await caller(userId)
    const [a, b] = await Promise.all([
      api.generate({ setId, requestId: "r1" }),
      api.generate({ setId, requestId: "r2" }),
    ])
    const { prisma } = await import("./db")
    const rows = await prisma.epsTest.findMany({ where: { id: { in: [a.id, b.id] } } })
    const [x, y] = rows.map((r) => r.targetCardIds as string[])
    expect(x.filter((id) => y.includes(id))).toHaveLength(0)
    expect(JSON.stringify(a)).not.toContain("correctAnswer")
  }, 60_000)

  it("nộp bài, lưu lịch sử, chặn người khác", async () => {
    const api = await caller(userId)
    const [test] = await api.history({ setId })
    const { attemptId } = await api.submit({ testId: test.id, answers: {} })
    const result = await api.attempt({ attemptId })
    expect(result.correct).toBe(0)
    expect(result.total).toBe(30)

    const other = await caller(otherId)
    await expect(other.get({ testId: test.id })).rejects.toThrow()
    await expect(other.attempt({ attemptId })).rejects.toThrow()
    expect(await other.history({ setId })).toHaveLength(0)
  }, 60_000)
})
