import { describe, expect, it } from "vitest"
import { reserveEpsTest, type EpsNewTest, type EpsStore } from "./eps-reservation"

type Row = EpsNewTest & { id: string; status: "GENERATING" | "READY" | "FAILED" }
const cards = [
  ...Array.from({ length: 80 }, (_, i) => ({ id: `v${i}`, type: "vocabulary" })),
  ...Array.from({ length: 10 }, (_, i) => ({ id: `g${i}`, type: "grammar" })),
]

/** Store trong bộ nhớ, khóa bằng chuỗi promise. Không thay cho test trên Postgres. */
function memoryStore() {
  const rows: Row[] = []
  const locks = new Map<string, Promise<unknown>>()
  const mine = (o: { userId: string; setId: string }) =>
    rows.filter((r) => r.userId === o.userId && r.setId === o.setId)
  const store: EpsStore = {
    withLock(owner, fn) {
      const key = `${owner.userId}:${owner.setId}`
      const next = (locks.get(key) ?? Promise.resolve()).then(() =>
        fn({
          findByRequestId: async (u, q) => rows.find((r) => r.userId === u && r.requestId === q) ?? null,
          getVocabulary: async () => ({
            title: "Set",
            cardIds: cards.filter((c) => c.type === "vocabulary").map((c) => c.id),
          }),
          listHistory: async (o) => mine(o).filter((r) => r.status !== "FAILED"),
          maxSeq: async (o) => mine(o).length,
          create: async (data) => {
            const row: Row = { ...data, id: `t${rows.length}`, status: "GENERATING" }
            rows.push(row)
            return row
          },
        }),
      )
      locks.set(key, next.catch(() => undefined))
      return next
    },
  }
  return { store, rows }
}

const input = (requestId: string, userId = "u1") => ({ userId, setId: "s", deviceId: "d", requestId })
const overlap = (a: string[], b: string[]) => a.filter((x) => b.includes(x)).length

describe("reserveEpsTest", () => {
  it("không lấy grammar card", async () => {
    const test = await reserveEpsTest(memoryStore().store, input("a"))
    expect(test.targetCardIds.every((id) => id.startsWith("v"))).toBe(true)
  })

  it("đề chưa làm vẫn tính vào lịch sử", async () => {
    const { store } = memoryStore()
    const first = await reserveEpsTest(store, input("a"))
    const second = await reserveEpsTest(store, input("b"))
    expect(overlap(first.targetCardIds, second.targetCardIds)).toBe(0)
  })

  it("hai yêu cầu đồng thời không chọn trùng từ", async () => {
    const { store } = memoryStore()
    const [a, b] = await Promise.all([reserveEpsTest(store, input("a")), reserveEpsTest(store, input("b"))])
    expect(overlap(a.targetCardIds, b.targetCardIds)).toBe(0)
    expect([a.seq, b.seq].sort()).toEqual([1, 2])
  })

  it("cùng requestId chỉ tạo một đề", async () => {
    const { store, rows } = memoryStore()
    await Promise.all([reserveEpsTest(store, input("a")), reserveEpsTest(store, input("a"))])
    expect(rows.length).toBe(1)
  })

  it("lịch sử tách theo người dùng", async () => {
    const { store } = memoryStore()
    await reserveEpsTest(store, input("a", "u1"))
    const other = await reserveEpsTest(store, input("b", "u2"))
    expect(other.seq).toBe(1)
    expect(Object.values(other.priorCounts).every((c) => c === 0)).toBe(true)
  })

  it("đề FAILED không tính vào lịch sử", async () => {
    const { store, rows } = memoryStore()
    await reserveEpsTest(store, input("a"))
    rows[0].status = "FAILED"
    const next = await reserveEpsTest(store, input("b"))
    expect(next.forcedRepeats).toBe(0)
    expect(Object.values(next.priorCounts).every((c) => c === 0)).toBe(true)
  })
})
