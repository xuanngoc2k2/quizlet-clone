import type { EpsTest, PrismaClient } from "@prisma/client"
import type { EpsReservation, EpsStore } from "./eps-reservation"

function toReservation(row: EpsTest): EpsReservation {
  return {
    id: row.id,
    seq: row.seq,
    targetCardIds: row.targetCardIds as string[],
    priorCounts: row.priorCounts as Record<string, number>,
    forcedRepeats: row.forcedRepeats,
  }
}

export function createEpsPrismaStore(prisma: PrismaClient): EpsStore {
  return {
    withLock: (owner, fn) =>
      prisma.$transaction(
        async (db) => {
          const key = `eps:${owner.userId}:${owner.setId}`
          await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`
          const where = { userId: owner.userId, setId: owner.setId }

          return fn({
            async findByRequestId(userId, requestId) {
              const row = await db.epsTest.findUnique({
                where: { userId_requestId: { userId, requestId } },
              })
              return row ? toReservation(row) : null
            },
            async getVocabulary(setId) {
              const set = await db.flashcardSet.findUnique({
                where: { id: setId },
                select: {
                  title: true,
                  cards: { where: { type: "vocabulary" }, select: { id: true } },
                },
              })
              return set ? { title: set.title, cardIds: set.cards.map((c) => c.id) } : null
            },
            async listHistory(_owner, pendingSince) {
              const rows = await db.epsTest.findMany({
                where: {
                  ...where,
                  OR: [
                    { status: "READY" },
                    { status: "GENERATING", createdAt: { gte: pendingSince } },
                  ],
                },
                orderBy: { seq: "asc" },
                select: { targetCardIds: true, priorCounts: true },
              })
              return rows.map((r) => ({
                targetCardIds: r.targetCardIds as string[],
                priorCounts: r.priorCounts as Record<string, number>,
              }))
            },
            async maxSeq() {
              const result = await db.epsTest.aggregate({ where, _max: { seq: true } })
              return result._max.seq ?? 0
            },
            async create(data) {
              return toReservation(await db.epsTest.create({ data }))
            },
          })
        },
        { maxWait: 15_000, timeout: 15_000 },
      ),
  }
}
