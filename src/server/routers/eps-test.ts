import { TRPCError } from "@trpc/server"
import type { EpsTest, Prisma } from "@prisma/client"
import { z } from "zod"
import { aiProcedure, protectedProcedure, router } from "../trpc"
import { prisma } from "../db"
import { callGeminiJSON } from "../lib/gemini"
import { reserveEpsTest } from "../lib/eps-reservation"
import { createEpsPrismaStore } from "../lib/eps-prisma-store"
import { generateEpsQuestions } from "../lib/eps-generator"
import { parseEpsJSON, planSlots, type EpsQuestion } from "@/lib/eps-questions"
import { EPS_CALL_TIMEOUT_MS, EPS_MIN_WORDS, EPS_QUESTION_COUNT } from "@/lib/eps-config"

const id = z.string().min(1).max(64)

/** Dữ liệu gửi cho người đang làm bài: không có đáp án và giải thích. */
function publicTest(row: EpsTest) {
  const questions = (row.questions ?? []) as unknown as EpsQuestion[]
  return {
    id: row.id,
    setId: row.setId,
    title: row.setTitle,
    questions: questions.map(({ questionNumber, questionType, question, options }) => ({
      questionNumber,
      questionType,
      question,
      options,
    })),
  }
}

async function ownReadyTest(testId: string, userId: string) {
  const row = await prisma.epsTest.findFirst({
    where: { id: testId, userId, status: "READY", deletedAt: null },
  })
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Không tìm thấy đề." })
  return row
}

export const epsTestRouter = router({
  setInfo: protectedProcedure.input(z.object({ setId: id })).query(async ({ input }) => {
    const set = await prisma.flashcardSet.findUnique({
      where: { id: input.setId },
      select: { title: true, _count: { select: { cards: { where: { type: "vocabulary" } } } } },
    })
    if (!set) throw new TRPCError({ code: "NOT_FOUND", message: "Không tìm thấy Set." })
    return {
      title: set.title,
      vocabularyCount: set._count.cards,
      questionCount: EPS_QUESTION_COUNT,
      minWords: EPS_MIN_WORDS,
    }
  }),

  generate: aiProcedure
    .input(z.object({ setId: id, requestId: id }))
    .mutation(async ({ input, ctx }) => {
      const cards = await prisma.flashcard.findMany({
        where: { setId: input.setId, type: "vocabulary" },
        select: { id: true, term: true, definition: true },
      })
      if (cards.length < EPS_MIN_WORDS) {
        throw new TRPCError({ code: "BAD_REQUEST", message: `Set cần ít nhất ${EPS_MIN_WORDS} từ vựng.` })
      }

      const reservation = await reserveEpsTest(createEpsPrismaStore(prisma), {
        ...input,
        userId: ctx.userId,
        deviceId: ctx.deviceId || "anonymous",
      }).catch((error: unknown) => {
        console.error("EPS reserve failed", error)
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Chưa tạo được đề. Bạn thử lại." })
      })
      if (!reservation.isNew) {
        const row = await prisma.epsTest.findUniqueOrThrow({ where: { id: reservation.id } })
        if (row.status === "READY") return publicTest(row)
        throw new TRPCError({ code: "CONFLICT", message: "Đề này đang được tạo hoặc đã lỗi." })
      }

      try {
        const slots = planSlots(reservation.targetCardIds, new Map(cards.map((c) => [c.id, c])))
        const questions = await generateEpsQuestions(slots, (prompt) =>
          callGeminiJSON(prompt, { temperature: 0.5, maxTokens: 8192, timeoutMs: EPS_CALL_TIMEOUT_MS, parse: parseEpsJSON }),
        )
        const row = await prisma.epsTest.update({
          where: { id: reservation.id },
          data: { status: "READY", questions: questions as unknown as Prisma.InputJsonValue },
        })
        return publicTest(row)
      } catch (error) {
        console.error("EPS generate failed", error)
        await prisma.epsTest.update({ where: { id: reservation.id }, data: { status: "FAILED" } })
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Chưa tạo được đề đạt yêu cầu. Bạn hãy thử lại sau ít phút.",
        })
      }
    }),

  get: protectedProcedure
    .input(z.object({ testId: id }))
    .query(async ({ input, ctx }) => publicTest(await ownReadyTest(input.testId, ctx.userId))),

  submit: protectedProcedure
    .input(z.object({ testId: id, answers: z.record(z.string().max(500)) }))
    .mutation(async ({ input, ctx }) => {
      const row = await ownReadyTest(input.testId, ctx.userId)
      const questions = row.questions as unknown as EpsQuestion[]
      const results = questions.map((q) => {
        const userAnswer = input.answers[String(q.questionNumber)] ?? ""
        return { questionNumber: q.questionNumber, userAnswer, isCorrect: userAnswer === q.correctAnswer }
      })
      const attempt = await prisma.epsAttempt.create({
        data: {
          testId: row.id,
          userId: ctx.userId,
          answers: input.answers,
          results,
          correct: results.filter((r) => r.isCorrect).length,
          total: results.length,
        },
      })
      return { attemptId: attempt.id }
    }),

  attempt: protectedProcedure.input(z.object({ attemptId: id })).query(async ({ input, ctx }) => {
    const attempt = await prisma.epsAttempt.findFirst({
      where: { id: input.attemptId, userId: ctx.userId },
      include: { test: true },
    })
    if (!attempt) throw new TRPCError({ code: "NOT_FOUND", message: "Không tìm thấy kết quả." })
    return {
      testId: attempt.testId,
      setId: attempt.test.setId,
      title: attempt.test.setTitle,
      correct: attempt.correct,
      total: attempt.total,
      results: attempt.results as { questionNumber: number; userAnswer: string; isCorrect: boolean }[],
      questions: attempt.test.questions as unknown as EpsQuestion[],
    }
  }),

  history: protectedProcedure.input(z.object({ setId: id.optional() })).query(({ input, ctx }) =>
    prisma.epsTest.findMany({
      where: { userId: ctx.userId, setId: input.setId, status: "READY", deletedAt: null },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        setId: true,
        setTitle: true,
        createdAt: true,
        attempts: {
          orderBy: { createdAt: "desc" },
          select: { id: true, correct: true, total: true, createdAt: true },
        },
      },
    }),
  ),

  hide: protectedProcedure.input(z.object({ testId: id })).mutation(async ({ input, ctx }) => {
    await prisma.epsTest.updateMany({
      where: { id: input.testId, userId: ctx.userId },
      data: { deletedAt: new Date() },
    })
    return { success: true }
  }),
})
