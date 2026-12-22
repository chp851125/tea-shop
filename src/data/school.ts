// 文教區專屬資料：校曆（考試週、寒暑假、假日）、各日型的人流、零用錢上限。數值皆為草案。純資料，不含邏輯。

export type DayType = 'classday' | 'exam' | 'weekend' | 'vacation'

export interface SchoolPeriod {
  id: 'exam' | 'winter' | 'summer'
  name: string
  type: 'exam' | 'vacation'
  /** [月, 日]，含頭尾，不跨年 */
  from: readonly [number, number]
  to: readonly [number, number]
}

export const SCHOOL_PERIODS: readonly SchoolPeriod[] = [
  { id: 'exam', name: '期末考週', type: 'exam', from: [1, 12], to: [1, 18] },
  { id: 'winter', name: '寒假', type: 'vacation', from: [1, 21], to: [2, 10] },
  { id: 'exam', name: '期中考週', type: 'exam', from: [4, 14], to: [4, 20] },
  { id: 'exam', name: '期末考週', type: 'exam', from: [6, 23], to: [6, 29] },
  { id: 'summer', name: '暑假', type: 'vacation', from: [7, 1], to: [8, 31] },
  { id: 'exam', name: '期中考週', type: 'exam', from: [11, 10], to: [11, 16] },
]

export interface DayTypeDef {
  name: string
  icon: string
  /** 開店前的說明 */
  hint: string
  /** 各小時（10–21）人流係數 */
  hourMult: Readonly<Record<number, number>>
  /** 整天人流倍率 */
  traffic: number
  /** 整天耐心倍率 */
  patience: number
  /** 客群出現權重倍率（沒列出為 1） */
  segments: Readonly<Record<string, number>>
  /** 放學時段：這段時間學生會結伴、也比較沒耐心 */
  rush?: { from: number; to: number; groupChance: number; patience: number }
}

export const DAY_TYPES: Readonly<Record<DayType, DayTypeDef>> = {
  classday: {
    name: '上課日',
    icon: '🔔',
    hint: '中午和 16:00 放學後爆量，放學的學生常結伴買、也趕時間。其他時段很冷清。',
    hourMult: { 10: 0.2, 11: 0.3, 12: 2.4, 13: 0.5, 14: 0.2, 15: 0.6, 16: 3.6, 17: 3.0, 18: 1.6, 19: 0.8, 20: 0.6, 21: 0.3 },
    traffic: 1,
    patience: 1,
    segments: {},
    rush: { from: 16, to: 18, groupChance: 0.35, patience: 0.85 },
  },
  exam: {
    name: '考試週',
    icon: '📝',
    hint: '放學爆量消失，改成晚上唸書的人潮；考生和老師變多，大家耐心都很差。',
    hourMult: { 10: 0.4, 11: 0.6, 12: 1.8, 13: 1.2, 14: 1.0, 15: 1.2, 16: 1.4, 17: 1.4, 18: 1.6, 19: 1.8, 20: 2.0, 21: 1.4 },
    traffic: 0.9,
    patience: 0.8,
    segments: { exam_student: 3, teacher: 1.5, varsity_player: 0.4, dance_club: 0.4, esports_kid: 0.6 },
  },
  weekend: {
    name: '假日',
    icon: '🛌',
    hint: '沒有放學人潮，人流平均；家長和小朋友比較多。',
    hourMult: { 10: 0.7, 11: 1.1, 12: 1.4, 13: 1.3, 14: 1.4, 15: 1.4, 16: 1.3, 17: 1.1, 18: 0.9, 19: 0.7, 20: 0.5, 21: 0.3 },
    traffic: 0.85,
    patience: 1.1,
    segments: { kid: 1.5, housewife: 1.8, pickup_dad: 1.8, exam_student: 0.5, teacher: 0.2, varsity_player: 1.2 },
  },
  vacation: {
    name: '寒暑假',
    icon: '🏖️',
    hint: '學生少一大截，下午是主力；小朋友、電競社和家長變多。',
    hourMult: { 10: 0.8, 11: 1.0, 12: 1.1, 13: 1.2, 14: 1.5, 15: 1.5, 16: 1.3, 17: 1.0, 18: 0.9, 19: 0.8, 20: 0.6, 21: 0.3 },
    traffic: 0.8,
    patience: 1.15,
    segments: { kid: 1.8, high_schooler: 0.5, exam_student: 0.4, teacher: 0.2, college_student: 0.4, esports_kid: 1.8, pickup_dad: 1.3, housewife: 1.8 },
  },
}

/** 學生的零用錢上限（一杯願意花的錢）；超過就明顯扣價格分。沒列出 = 沒有上限。 */
export const STUDENT_BUDGET: Readonly<Record<string, number>> = {
  kid: 40,
  high_schooler: 60,
  exam_student: 70,
  varsity_player: 55,
  dance_club: 70,
  esports_kid: 55,
  college_student: 75,
}
/** 寒假有壓歲錢：零用錢上限倍率 */
export const WINTER_BUDGET_MULT = 1.4
/** 價格／零用錢上限 → 價格分上限（折線內插） */
export const BUDGET_SCORE_POINTS: readonly (readonly [number, number])[] = [
  [1.0, 10],
  [1.2, 6],
  [1.5, 2],
  [2.0, 0],
]
