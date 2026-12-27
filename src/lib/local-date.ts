/**
 * Ngày "YYYY-MM-DD" theo giờ địa phương của người học.
 * tzOffset lấy từ Date.getTimezoneOffset() (Việt Nam = -420).
 */
export function localDate(tzOffset: number, daysAgo = 0, now = new Date()) {
  return new Date(now.getTime() - tzOffset * 60_000 - daysAgo * 86_400_000)
    .toISOString()
    .slice(0, 10)
}
