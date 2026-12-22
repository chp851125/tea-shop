// 工業區專屬資料：廠區行事曆（三班交接、趕工期、假日、歲修）、交接班時段、團購。數值皆為草案。純資料，不含邏輯。

export type FactoryDayType = 'shift' | 'overtime' | 'holiday' | 'overhaul'

export interface FactoryPeriod {
  name: string
  type: 'overtime' | 'overhaul'
  /** [月, 日]，含頭尾，不跨年 */
  from: readonly [number, number]
  to: readonly [number, number]
}

export const FACTORY_PERIODS: readonly FactoryPeriod[] = [
  { name: '春節歲修', type: 'overhaul', from: [2, 1], to: [2, 10] },
  { name: '旺季趕工', type: 'overtime', from: [3, 10], to: [3, 31] },
  { name: '夏季歲修', type: 'overhaul', from: [7, 14], to: [7, 20] },
  { name: '旺季趕工', type: 'overtime', from: [9, 5], to: [10, 5] },
  { name: '年底趕工', type: 'overtime', from: [12, 10], to: [12, 31] },
]

export interface ShiftWindow {
  /** 起（含）、迄（不含）小時 */
  from: number
  to: number
  /** 畫面上的橫幅文字 */
  name: string
}

const SHIFTS: readonly ShiftWindow[] = [
  { from: 12, to: 13, name: '午休鐘響' },
  { from: 16, to: 17, name: '日夜班交接' },
  { from: 20, to: 21, name: '加班下工' },
]

export interface FactoryDayDef {
  name: string
  icon: string
  /** 開店前的說明 */
  hint: string
  /** 各小時（10–21）人流係數 */
  hourMult: Readonly<Record<number, number>>
  /** 整天人流倍率、耐心倍率 */
  traffic: number
  patience: number
  /** 客群出現權重倍率（沒列出為 1） */
  segments: Readonly<Record<string, number>>
  /** 交接班時段：人潮集中、趕打卡沒耐心、揪團機率高 */
  shifts: readonly ShiftWindow[]
  shiftPatience: number
  /** 一位客人幫整組買的機率：交接班時段、其他時段 */
  shiftBulk: number
  otherBulk: number
}

export const FACTORY_DAYS: Readonly<Record<FactoryDayType, FactoryDayDef>> = {
  shift: {
    name: '上工日',
    icon: '🏭',
    hint: '12:00、16:00、20:00 交接班時人潮瞬間湧入、趕打卡沒耐心，常有人幫整組代買；其他時段幾乎沒人。',
    hourMult: { 10: 0.3, 11: 0.4, 12: 3.6, 13: 0.4, 14: 0.25, 15: 0.4, 16: 3.4, 17: 0.8, 18: 0.5, 19: 0.5, 20: 3.0, 21: 0.5 },
    traffic: 1,
    patience: 1,
    segments: {},
    shifts: SHIFTS,
    shiftPatience: 0.75,
    shiftBulk: 0.12,
    otherBulk: 0.02,
  },
  overtime: {
    name: '趕工期',
    icon: '🔥',
    hint: '全廠加班：人更多、晚上那波特別大，代買的單更多更大，但大家更沒耐心。',
    hourMult: { 10: 0.4, 11: 0.5, 12: 3.4, 13: 0.5, 14: 0.4, 15: 0.5, 16: 3.2, 17: 1.0, 18: 1.2, 19: 0.8, 20: 4.0, 21: 1.0 },
    traffic: 1.15,
    patience: 0.9,
    segments: { line_lead: 1.3, qc: 1.2 },
    shifts: SHIFTS,
    shiftPatience: 0.75,
    shiftBulk: 0.17,
    otherBulk: 0.02,
  },
  holiday: {
    name: '廠區假日',
    icon: '💤',
    hint: '大部分產線休息，沒有交接班人潮，只有留守的人慢慢晃過來。適合省行銷費。',
    hourMult: { 10: 0.8, 11: 1.1, 12: 1.4, 13: 1.2, 14: 1.1, 15: 1.2, 16: 1.1, 17: 1.0, 18: 0.9, 19: 0.8, 20: 0.6, 21: 0.4 },
    traffic: 0.6,
    patience: 1.25,
    segments: { line_lead: 0.3, canteen: 0.4, trucker: 1.5 },
    shifts: [],
    shiftPatience: 1,
    shiftBulk: 0,
    otherBulk: 0.02,
  },
  overhaul: {
    name: '歲修週',
    icon: '🛠️',
    hint: '停線大保養：人變少，以焊接與搬運的師傅為主，偶爾有一整組代買。',
    hourMult: { 10: 0.6, 11: 0.8, 12: 2.4, 13: 0.8, 14: 0.8, 15: 1.0, 16: 2.0, 17: 1.0, 18: 0.8, 19: 0.6, 20: 0.6, 21: 0.3 },
    traffic: 0.65,
    patience: 1.1,
    segments: { welder: 2.2, forklift: 1.3, line_lead: 0.4, qc: 0.5, canteen: 0.5 },
    shifts: SHIFTS.slice(0, 2),
    shiftPatience: 0.85,
    shiftBulk: 0.1,
    otherBulk: 0.02,
  },
}

// ---------- 團購（大量訂單） ----------

/** 價格分低於此值，或總評低於 BULK_MIN_OVERALL，不會揪團 */
export const BULK_MIN_PRICE_SCORE = 7
export const BULK_MIN_OVERALL = 6
/** 客群的揪團機率倍率、杯數上限加成（沒列出 = 1 倍、+0） */
export const BULK_SEGMENTS: Readonly<Record<string, { chance: number; extra: number }>> = {
  line_lead: { chance: 2.5, extra: 3 },
  canteen: { chance: 1.8, extra: 2 },
}
/** 杯數上限 = min(BULK_MAX, BULK_BASE_MAX + 口碑 ÷ BULK_REP_PER_CUP + 客群加成)；下限 BULK_MIN */
export const BULK_MIN = 3
export const BULK_BASE_MAX = 4
export const BULK_REP_PER_CUP = 20
export const BULK_MAX = 12
/** 每多一杯，櫃檯占用時間多幾倍的單杯秒數 */
export const BULK_SEC_PER_EXTRA = 0.4
