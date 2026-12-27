import { z } from "zod"
import { TRPCError } from "@trpc/server"
import { Prisma } from "@prisma/client"
import { router, publicProcedure, protectedProcedure, isAdmin } from "../trpc"
import { prisma } from "../db"

async function attachProgressToSets(sets: any[], ctx: any) {
  if (sets.length === 0) return sets
  
  const setIds = sets.map((s: any) => s.id)
  const progressCounts = await prisma.cardProgress.groupBy({
    by: ['setId'],
    where: {
      setId: { in: setIds },
      srsState: 'review',
      ...(ctx.userId ? { userId: ctx.userId } : { deviceId: ctx.deviceId })
    },
    _count: {
      _all: true
    }
  })
  
  const countMap = new Map(progressCounts.map(p => [p.setId, p._count._all]))
  
  return sets.map(set => ({
    ...set,
    graduatedCount: countMap.get(set.id) || 0
  }))
}

const cardInput = z.object({
  term: z.string().min(1),
  definition: z.string().min(1),
  type: z.enum(["vocabulary", "grammar"]).default("vocabulary"),
})

// Owners manage their own sets; admins also manage public (unowned) sets
function canManageSet(
  set: { userId: string | null },
  ctx: { userId: string; user: Parameters<typeof isAdmin>[0] },
) {
  return set.userId === ctx.userId || (set.userId === null && isAdmin(ctx.user))
}

export const setsRouter = router({
  list: publicProcedure
    .input(
      z.object({
        search: z.string().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { search } = input
      const sets = await prisma.flashcardSet.findMany({
        where: {
          // Browse Sets only shows public, unowned sets (managed later by admins)
          userId: null,
          ...(search
            ? {
                OR: [
                  { title: { contains: search } },
                  { description: { contains: search } },
                  { cards: { some: { term: { contains: search } } } },
                ],
              }
            : {}),
        },
        include: {
          _count: { select: { cards: true } },
        },
        orderBy: { updatedAt: "desc" },
      })
      return attachProgressToSets(sets, ctx)
    }),

  my: publicProcedure.query(async ({ ctx }) => {
    if (!ctx.userId) return []
    const sets = await prisma.flashcardSet.findMany({
      where: { userId: ctx.userId },
      include: {
        _count: { select: { cards: true } },
      },
      orderBy: { updatedAt: "desc" },
    })
    return attachProgressToSets(sets, ctx)
  }),

  canPublish: publicProcedure.query(({ ctx }) => isAdmin(ctx.user)),

  getById: publicProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const set = await prisma.flashcardSet.findUnique({
        where: { id: input.id },
        include: {
          cards: { orderBy: { order: "asc" } },
        },
      })
      if (!set) throw new Error("Set not found")
      return { ...set, canManage: canManageSet(set, ctx) }
    }),

  create: protectedProcedure
    .input(
      z.object({
        title: z.string().min(1, "Title is required"),
        description: z.string().optional(),
        cards: z.array(cardInput).min(1, "At least 1 card required"),
        isPublic: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (input.isPublic && !isAdmin(ctx.user)) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Admin access required" })
      }
      const set = await prisma.flashcardSet.create({
        data: {
          title: input.title,
          description: input.description,
          userId: input.isPublic ? null : ctx.userId,
          cards: {
            create: input.cards.map((card, i) => ({
              term: card.term,
              definition: card.definition,
              type: card.type,
              order: i,
            })),
          },
        },
        include: { cards: { orderBy: { order: "asc" } } },
      })
      return set
    }),

  addCard: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        card: cardInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const set = await prisma.flashcardSet.findUnique({
        where: { id: input.id },
        select: { userId: true },
      })
      if (!set) throw new TRPCError({ code: "NOT_FOUND", message: "Set not found" })
      if (!canManageSet(set, ctx)) throw new TRPCError({ code: "FORBIDDEN" })

      const lastCard = await prisma.flashcard.findFirst({
        where: { setId: input.id },
        orderBy: { order: "desc" },
        select: { order: true },
      })
      const card = await prisma.flashcard.create({
        data: {
          setId: input.id,
          term: input.card.term,
          definition: input.card.definition,
          type: input.card.type,
          order: (lastCard?.order ?? -1) + 1,
        },
      })
      await prisma.flashcardSet.update({
        where: { id: input.id },
        data: { updatedAt: new Date() },
      })
      return card
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        title: z.string().min(1).optional(),
        description: z.string().optional(),
        cards: z
          .array(cardInput.extend({ id: z.string().optional() }))
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const existing = await prisma.flashcardSet.findUnique({
        where: { id: input.id },
        select: { userId: true },
      })
      if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Set not found" })
      if (!canManageSet(existing, ctx)) throw new TRPCError({ code: "FORBIDDEN" })

      const { cards } = input
      await prisma.$transaction(async (tx) => {
        await tx.flashcardSet.update({
          where: { id: input.id },
          data: { title: input.title, description: input.description, updatedAt: new Date() },
        })
        if (!cards) return

        // Keep existing card rows so learners' progress is not cascade-deleted
        const current = await tx.flashcard.findMany({
          where: { setId: input.id },
          select: { id: true, term: true },
        })
        const termById = new Map(current.map((c) => [c.id, c.term]))
        const keptIds = cards.flatMap((c) => (c.id && termById.has(c.id) ? [c.id] : []))

        await tx.flashcard.deleteMany({ where: { setId: input.id, id: { notIn: keptIds } } })

        for (const [order, card] of cards.entries()) {
          const data = { term: card.term, definition: card.definition, type: card.type, order }
          if (card.id && termById.has(card.id)) {
            const termChanged = termById.get(card.id) !== card.term
            await tx.flashcard.update({
              where: { id: card.id },
              data: { ...data, ...(termChanged ? { examples: Prisma.DbNull } : {}) },
            })
          } else {
            await tx.flashcard.create({ data: { ...data, setId: input.id } })
          }
        }
      }, { timeout: 30_000 })

      return prisma.flashcardSet.findUnique({
        where: { id: input.id },
        include: { cards: { orderBy: { order: "asc" } } },
      })
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const existing = await prisma.flashcardSet.findUnique({
        where: { id: input.id },
        select: { userId: true },
      })
      if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Set not found" })
      if (!canManageSet(existing, ctx)) throw new TRPCError({ code: "FORBIDDEN" })
      await prisma.flashcardSet.delete({ where: { id: input.id } })
      return { success: true }
    }),
})