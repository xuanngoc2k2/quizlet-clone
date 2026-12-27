export const EPS_QUESTION_COUNT = 30
export const EPS_MIN_WORDS = 6
/** Đề đang sinh quá thời gian này coi như đã hỏng. */
export const EPS_GENERATING_TTL_MS = 10 * 60 * 1000

export const EPS_DISTRIBUTION = {
  meaning_ko_vi: 7,
  word_vi_ko: 7,
  cloze: 8,
  situation: 4,
  sign: 4,
} as const
export type EpsType = keyof typeof EPS_DISTRIBUTION
export const EPS_BATCH_SIZE = 10
export const EPS_MAX_ROUNDS = 6
export const EPS_CALL_TIMEOUT_MS = 30_000
/** Không mở vòng mới sau mốc này: mốc + 2 lượt gọi phải nhỏ hơn maxDuration (300s). */
export const EPS_DEADLINE_MS = 150_000
