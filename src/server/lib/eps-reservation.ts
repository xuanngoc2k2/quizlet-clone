import { EPS_GENERATING_TTL_MS } from "@/lib/eps-config"
import { selectEpsTargets, type EpsPastTest, type EpsSelection } from "@/lib/eps-selection"

export type EpsOwner = { userId: string; setId: string }
export type EpsReserveInput = EpsOwner & { deviceId: string; requestId: string }
export type EpsReservation = EpsSelection & { id: string; seq: number }

export type EpsNewTest = EpsReserveInput & EpsSelection & { seq: number; setTitle: string }

export type EpsTx = {
  findByRequestId(userId: string, requestId: string): Promise<EpsReservation | null>
  getVocabulary(setId: string): Promise<{ title: string; cardIds: string[] } | null>
  /** Đề READY, và đề GENERATING tạo sau `pendingSince`, xếp theo seq tăng dần. */
  listHistory(owner: EpsOwner, pendingSince: Date): Promise<EpsPastTest[]>
  maxSeq(owner: EpsOwner): Promise<number>
  create(data: EpsNewTest): Promise<EpsReservation>
}

export type EpsStore = {
  /** Chạy `fn` độc quyền theo (userId, setId). */
  withLock<T>(owner: EpsOwner, fn: (tx: EpsTx) => Promise<T>): Promise<T>
}

/** Chọn từ và giữ chỗ trong cùng một khóa. Gọi AI SAU khi hàm này trả về. */
export function reserveEpsTest(
  store: EpsStore,
  input: EpsReserveInput,
  now: Date = new Date(),
): Promise<EpsReservation & { isNew: boolean }> {
  return store.withLock(input, async (tx) => {
    const existing = await tx.findByRequestId(input.userId, input.requestId)
    if (existing) return { ...existing, isNew: false }

    const set = await tx.getVocabulary(input.setId)
    if (!set) throw new Error("Không tìm thấy Set.")

    const history = await tx.listHistory(input, new Date(now.getTime() - EPS_GENERATING_TTL_MS))
    const selection = selectEpsTargets(set.cardIds, history)
    const seq = (await tx.maxSeq(input)) + 1
    const created = await tx.create({ ...input, ...selection, seq, setTitle: set.title })
    return { ...created, isNew: true }
  })
}
