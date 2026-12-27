import type { PrismaClient } from "@prisma/client"
import { localDate } from "@/lib/local-date"

type Learner = {
  prisma: PrismaClient
  userId?: string | null
  deviceId?: string | null
  tzOffset: number
}

/**
 * Cộng số thẻ đã học hôm nay, dùng cho streak và biểu đồ hoạt động.
 * Lỗi ở đây không được làm hỏng việc lưu tiến độ thẻ.
 */
export async function logStudyActivity({ prisma, userId, deviceId, tzOffset }: Learner, count = 1) {
  const device = deviceId || userId
  if (!device) return null
  const date = localDate(tzOffset)
  const owner = userId ? { userId } : {}

  try {
    return await prisma.studyActivity.upsert({
      where: { deviceId_date: { deviceId: device, date } },
      create: { deviceId: device, date, count, ...owner },
      update: { count: { increment: count }, ...owner },
    })
  } catch (error) {
    console.error("Failed to log study activity:", error)
    return null
  }
}
