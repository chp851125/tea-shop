// 日曆：月份、日、星期。月份由 App 的 month 狀態為準，這裡只負責往下一天推進。

export const WEEKDAY_NAMES = ['日', '一', '二', '三', '四', '五', '六'] as const

/** 各月天數（不計閏年） */
export const DAYS_IN_MONTH: readonly number[] = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

export interface GameDate {
  month: number
  /** 1 起算 */
  day: number
  /** 0=日 … 6=六 */
  weekday: number
}

export function nextDate(d: GameDate): GameDate {
  const weekday = (d.weekday + 1) % 7
  if (d.day < DAYS_IN_MONTH[d.month - 1]) return { month: d.month, day: d.day + 1, weekday }
  return { month: (d.month % 12) + 1, day: 1, weekday }
}

export function weekdayName(weekday: number): string {
  return WEEKDAY_NAMES[((weekday % 7) + 7) % 7]
}
