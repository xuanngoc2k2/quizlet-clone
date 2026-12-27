import { z } from "zod"
import { router, publicProcedure } from "../trpc"
import { logStudyActivity } from "../lib/study-activity"
import { calculateSRS, dueFilter, isNotYetDue, schedulePractice } from "@/lib/srs"
import type { SrsCard } from "@/lib/srs"

export const cardProgressRouter = router({
  getBySet: publicProcedure
    .input(z.object({ setId: z.string() }))
    .query(async ({ ctx, input }) => {
      if (!ctx.userId && !ctx.deviceId) return {} as Record<string, number>
      const records = await ctx.prisma.cardProgress.findMany({
        where: ctx.userId
          ? { setId: input.setId, userId: ctx.userId }
          : { setId: input.setId, deviceId: ctx.deviceId },
      })
      const result: Record<string, number> = {}
      for (const r of records) {
        result[r.cardId] = r.rememberedCount
      }
      return result
    }),

  // Lấy SRS data cho toàn bộ cards trong một Set
  getSrsBySet: publicProcedure
    .input(z.object({ setId: z.string() }))
    .query(async ({ ctx, input }) => {
      if (!ctx.userId && !ctx.deviceId) return {} as Record<string, SrsCard & { srsDue: Date }>
      const records = await ctx.prisma.cardProgress.findMany({
        where: ctx.userId
          ? { setId: input.setId, userId: ctx.userId }
          : { setId: input.setId, deviceId: ctx.deviceId },
      })
      const result: Record<string, SrsCard & { srsDue: Date }> = {}
      for (const r of records) {
        result[r.cardId] = {
          srsInterval: r.srsInterval,
          srsEase: r.srsEase,
          srsLapses: r.srsLapses,
          srsState: r.srsState as SrsCard["srsState"],
          srsDue: r.srsDue,
        }
      }
      return result
    }),

  // Kết quả đúng/sai từ Learn, Quiz, Spell, Match
  practice: publicProcedure
    .input(z.object({ setId: z.string(), cardId: z.string(), correct: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.userId && !ctx.deviceId) return
      const deviceId = ctx.deviceId || "anonymous"
      let existing = null
      if (ctx.userId) {
        existing = await ctx.prisma.cardProgress.findFirst({
          where: { userId: ctx.userId, cardId: input.cardId },
          orderBy: { updatedAt: "desc" },
        })
      } else {
        existing = await ctx.prisma.cardProgress.findUnique({
          where: {
            deviceId_cardId: { deviceId, cardId: input.cardId },
          },
        })
      }

      const result = schedulePractice(
        existing
          ? { ...existing, srsState: existing.srsState as SrsCard["srsState"] }
          : { srsInterval: 0, srsEase: 2.5, srsLapses: 0, srsState: "new" },
        input.correct,
        ctx.tzOffset,
      )

      if (existing) {
        await ctx.prisma.cardProgress.update({
          where: { id: existing.id },
          // Trả lời sai: đếm lại từ 0 để thẻ rời nhóm "đã nhớ nhiều lần"
          data: { rememberedCount: input.correct ? { increment: 1 } : 0, ...result },
        })
      } else {
        await ctx.prisma.cardProgress.create({
          data: {
            deviceId: ctx.userId ? `user:${ctx.userId}` : deviceId,
            cardId: input.cardId,
            setId: input.setId,
            rememberedCount: input.correct ? 1 : 0,
            userId: ctx.userId || null,
            ...result,
          },
        })
      }

      await logStudyActivity(ctx)
    }),

  // Đánh giá thẻ với SRS (Again/Hard/Good/Easy)
  review: publicProcedure
    .input(
      z.object({
        setId: z.string(),
        cardId: z.string(),
        rating: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (!ctx.userId && !ctx.deviceId) return
      const deviceId = ctx.deviceId || "anonymous"

      let existing = null
      if (ctx.userId) {
        existing = await ctx.prisma.cardProgress.findFirst({
          where: { userId: ctx.userId, cardId: input.cardId },
          orderBy: { updatedAt: "desc" },
        })
      } else {
        existing = await ctx.prisma.cardProgress.findUnique({
          where: {
            deviceId_cardId: { deviceId, cardId: input.cardId },
          },
        })
      }

      const currentCard: SrsCard = existing
        ? {
            srsInterval: existing.srsInterval,
            srsEase: existing.srsEase,
            srsLapses: existing.srsLapses,
            srsState: existing.srsState as SrsCard["srsState"],
          }
        : {
            srsInterval: 0,
            srsEase: 2.5,
            srsLapses: 0,
            srsState: "new",
          }

      // Thẻ dài hạn chưa đến hạn: chỉ "Quên" mới đổi lịch
      const keepSchedule =
        !!existing &&
        input.rating > 0 &&
        existing.srsInterval >= 1440 &&
        isNotYetDue({ ...currentCard, srsDue: existing.srsDue }, ctx.tzOffset)

      const srsResult =
        keepSchedule && existing
          ? { ...currentCard, srsDue: existing.srsDue }
          : calculateSRS(currentCard, input.rating)

      // Nếu Good hoặc Easy → tăng rememberedCount như cũ để tương thích
      const rememberIncrement = input.rating >= 2 ? 1 : 0

      if (existing) {
        await ctx.prisma.cardProgress.update({
          where: { id: existing.id },
          data: {
            // "Quên": đếm lại từ 0
            rememberedCount: input.rating === 0 ? 0 : { increment: rememberIncrement },
            srsInterval: srsResult.srsInterval,
            srsEase: srsResult.srsEase,
            srsLapses: srsResult.srsLapses,
            srsState: srsResult.srsState,
            srsDue: srsResult.srsDue,
          },
        })
      } else {
        await ctx.prisma.cardProgress.create({
          data: {
            deviceId: ctx.userId ? `user:${ctx.userId}` : deviceId,
            cardId: input.cardId,
            setId: input.setId,
            rememberedCount: rememberIncrement,
            srsInterval: srsResult.srsInterval,
            srsEase: srsResult.srsEase,
            srsLapses: srsResult.srsLapses,
            srsState: srsResult.srsState,
            srsDue: srsResult.srsDue,
            userId: ctx.userId || null,
          },
        })
      }

      await logStudyActivity(ctx)

      return srsResult
    }),

  // Lấy tất cả thẻ đến hạn ôn (cho Daily Review - R-08)
  getDueByDevice: publicProcedure
    .query(async ({ ctx }) => {
      if (!ctx.userId && !ctx.deviceId) return []
      const records = await ctx.prisma.cardProgress.findMany({
        where: ctx.userId
          ? { userId: ctx.userId, OR: dueFilter(ctx.tzOffset), srsState: { not: "new" } }
          : { deviceId: ctx.deviceId, OR: dueFilter(ctx.tzOffset), srsState: { not: "new" } },
        orderBy: { updatedAt: "desc" },
      })

      // Deduplicate in memory (in case user has multiple deviceId records)
      const uniqueRecords = new Map()
      for (const r of records) {
        if (!uniqueRecords.has(r.cardId)) {
          uniqueRecords.set(r.cardId, r)
        }
      }
      
      // Sort by due date ascending
      return Array.from(uniqueRecords.values()).sort((a, b) => a.srsDue.getTime() - b.srsDue.getTime())
    }),

  // Lấy cards due kèm đầy đủ term/definition/setTitle (Daily Review Dashboard)
  getDueWithDetails: publicProcedure
    .query(async ({ ctx }) => {
      if (!ctx.userId && !ctx.deviceId) return []
      const records = await ctx.prisma.cardProgress.findMany({
        where: ctx.userId
          ? { userId: ctx.userId, OR: dueFilter(ctx.tzOffset), srsState: { not: "new" } }
          : { deviceId: ctx.deviceId, OR: dueFilter(ctx.tzOffset), srsState: { not: "new" } },
        include: {
          card: {
            include: {
              set: { select: { id: true, title: true } },
            },
          },
        },
        orderBy: { updatedAt: "desc" },
      })
      
      const uniqueRecords = new Map()
      for (const r of records) {
        if (!uniqueRecords.has(r.cardId)) {
          uniqueRecords.set(r.cardId, r)
        }
      }
      
      const deduplicated = Array.from(uniqueRecords.values()).sort((a, b) => a.srsDue.getTime() - b.srsDue.getTime())

      return deduplicated.map((r) => ({
        cardId: r.cardId,
        setId: r.setId,
        setTitle: r.card.set.title,
        term: r.card.term,
        definition: r.card.definition,
        srsInterval: r.srsInterval,
        srsEase: r.srsEase,
        srsLapses: r.srsLapses,
        srsState: r.srsState,
        srsDue: r.srsDue,
      }))
    }),
})
