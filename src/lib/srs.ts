/**
 * Spaced Repetition System — SM-2 Algorithm
 *
 * Rating scale:
 *   0 = Again  (Quên hoàn toàn)
 *   1 = Hard   (Nhớ nhưng khó)
 *   2 = Good   (Nhớ tốt)
 *   3 = Easy   (Quá dễ)
 *
 * State:
 *   "new"      — chưa học lần nào
 *   "learning" — đang trong giai đoạn học (interval < 1 ngày)
 *   "review"   — đã qua giai đoạn learning, ôn theo khoảng cách dài
 */

export type SrsRating = 0 | 1 | 2 | 3
export type SrsState = "new" | "learning" | "review"

export interface SrsCard {
  srsInterval: number  // phút
  srsEase: number      // hệ số dễ (mặc định 2.5)
  srsLapses: number    // số lần quên
  srsState: SrsState
}

export interface SrsResult {
  srsInterval: number
  srsEase: number
  srsLapses: number
  srsState: SrsState
  srsDue: Date
}

const MIN_EASE = 1.3
const MAX_INTERVAL = 180 * 1440 // trần 180 ngày (phút)

// Các khoảng học ban đầu (phút) cho giai đoạn "learning"
const LEARNING_STEPS = [1, 10] // 1 phút → 10 phút
const GRADUATING_INTERVAL = 1440 // 1 ngày (phút) khi tốt nghiệp từ learning
const EASY_INTERVAL = 4 * 1440  // 4 ngày khi Easy từ learning

/**
 * Tính toán SRS mới dựa trên đánh giá của người dùng.
 */
export function calculateSRS(card: SrsCard, rating: SrsRating): SrsResult {
  const now = new Date()
  let { srsInterval, srsEase, srsLapses, srsState } = card

  if (srsState === "new" || srsState === "learning") {
    // ─── Giai đoạn Learning ───────────────────────────────────────────────
    if (rating === 0) {
      // Again: reset về bước đầu tiên
      srsInterval = LEARNING_STEPS[0]
      srsState = "learning"
    } else if (rating === 1) {
      // Hard: ở lại bước hiện tại
      const idx = LEARNING_STEPS.findIndex((s) => s >= srsInterval)
      srsInterval = LEARNING_STEPS[Math.max(0, idx)]
      srsState = "learning"
    } else if (rating === 2) {
      // Good: tiến lên bước kế tiếp, hoặc tốt nghiệp sang review
      const currentIdx = LEARNING_STEPS.findIndex((s) => s >= srsInterval)
      if (currentIdx >= LEARNING_STEPS.length - 1) {
        // Tốt nghiệp
        srsInterval = GRADUATING_INTERVAL
        srsState = "review"
      } else {
        srsInterval = LEARNING_STEPS[currentIdx + 1]
        srsState = "learning"
      }
    } else {
      // Easy: tốt nghiệp ngay với khoảng dài
      srsInterval = EASY_INTERVAL
      srsEase = Math.min(srsEase + 0.15, 5)
      srsState = "review"
    }
  } else {
    // ─── Giai đoạn Review ────────────────────────────────────────────────
    if (rating === 0) {
      // Again: Lapse — reset về learning
      srsLapses += 1
      srsInterval = LEARNING_STEPS[0]
      srsEase = Math.max(srsEase - 0.2, MIN_EASE)
      srsState = "learning"
    } else if (rating === 1) {
      // Hard: interval * 1.2, ease giảm
      srsInterval = Math.round(srsInterval * 1.2)
      srsEase = Math.max(srsEase - 0.15, MIN_EASE)
      srsState = "review"
    } else if (rating === 2) {
      // Good: interval * ease
      srsInterval = Math.round(srsInterval * srsEase)
      srsState = "review"
    } else {
      // Easy: interval * ease * 1.3, ease tăng
      srsInterval = Math.round(srsInterval * srsEase * 1.3)
      srsEase = Math.min(srsEase + 0.15, 5)
      srsState = "review"
    }
  }

  srsInterval = Math.min(srsInterval, MAX_INTERVAL)
  const srsDue = new Date(now.getTime() + srsInterval * 60 * 1000)

  return { srsInterval, srsEase, srsLapses, srsState, srsDue }
}

/**
 * Trả về label preview thời gian hiển thị trên mỗi nút.
 * VD: "10m", "1d", "4d"
 */
export function formatInterval(minutes: number): string {
  if (minutes < 60) return `${minutes}m`
  if (minutes < 1440) return `${Math.round(minutes / 60)}h`
  if (minutes < 43200) return `${Math.round(minutes / 1440)}d`
  return `${Math.round(minutes / 43200)}mo`
}

/**
 * Tính preview interval cho 4 nút dựa trên card hiện tại.
 */
export function getButtonPreviews(
  card: SrsCard & { srsDue?: Date },
  tzOffset = 0,
): Record<SrsRating, string> {
  // Chưa đến hạn: chỉ "Quên" mới đổi lịch
  if (card.srsInterval >= GRADUATING_INTERVAL && isNotYetDue(card, tzOffset)) {
    const again = formatInterval(calculateSRS(card, 0).srsInterval)
    return { 0: again, 1: "giữ lịch", 2: "giữ lịch", 3: "giữ lịch" }
  }
  return {
    0: formatInterval(calculateSRS(card, 0).srsInterval),
    1: formatInterval(calculateSRS(card, 1).srsInterval),
    2: formatInterval(calculateSRS(card, 2).srsInterval),
    3: formatInterval(calculateSRS(card, 3).srsInterval),
  }
}

function endOfLocalDay(tzOffset: number, now = new Date()) {
  const offsetMs = tzOffset * 60_000
  const dayMs = 86_400_000
  const localDay = Math.floor((now.getTime() - offsetMs) / dayMs)
  return new Date((localDay + 1) * dayMs + offsetMs)
}

/**
 * Thẻ đã hẹn và chưa đến hạn. Cùng quy tắc với dueFilter: khoảng từ 1 ngày
 * trở lên tính đến hết ngày địa phương, bước học ngắn hơn tính theo giờ.
 */
export function isNotYetDue(
  card: SrsCard & { srsDue?: Date },
  tzOffset: number,
  now = new Date(),
) {
  if (card.srsState === "new" || !card.srsDue) return false
  return card.srsInterval >= GRADUATING_INTERVAL
    ? card.srsDue >= endOfLocalDay(tzOffset, now)
    : card.srsDue > now
}

/**
 * Lịch ôn cho kết quả đúng/sai ở Learn, Quiz, Spell, Match.
 * Trả về null nếu không nên đổi lịch: trả lời đúng một thẻ chưa đến hạn,
 * để luyện nhiều lần trong ngày không đẩy thẻ ra quá xa.
 */
export function schedulePractice(
  card: SrsCard & { srsDue?: Date },
  correct: boolean,
  tzOffset = 0,
): SrsResult | null {
  if (correct && isNotYetDue(card, tzOffset)) return null
  return calculateSRS(card, correct ? 2 : 0)
}

/**
 * Điều kiện Prisma cho thẻ đến hạn. Bước học (< 1 ngày) tính theo giờ;
 * khoảng từ 1 ngày trở lên đến hạn từ đầu ngày theo giờ địa phương.
 * tzOffset lấy từ Date.getTimezoneOffset() (Việt Nam = -420).
 */
export function dueFilter(tzOffset: number, now = new Date()) {
  const endOfToday = endOfLocalDay(tzOffset, now)
  return [
    { srsDue: { lte: now } },
    { srsInterval: { gte: GRADUATING_INTERVAL }, srsDue: { lt: endOfToday } },
  ]
}
