import { DAY_TYPES, SCHOOL_PERIODS, type DayType, type SchoolPeriod } from '../data/school'
import { nextDate, type GameDate } from './calendar'

// 校曆判定：與 React 無關的純函式。

export function periodOf(month: number, day: number): SchoolPeriod | undefined {
  const v = month * 100 + day
  return SCHOOL_PERIODS.find((p) => v >= p.from[0] * 100 + p.from[1] && v <= p.to[0] * 100 + p.to[1])
}

/** 寒暑假 > 考試週 > 週末 > 上課日。 */
export function dayTypeOf(d: GameDate): DayType {
  const p = periodOf(d.month, d.day)
  if (p) return p.type
  return d.weekday === 0 || d.weekday === 6 ? 'weekend' : 'classday'
}

/** 畫面用的日型名稱（寒假、期中考週等）。 */
export function dayLabel(d: GameDate): string {
  const def = DAY_TYPES[dayTypeOf(d)]
  return `${def.icon} ${periodOf(d.month, d.day)?.name ?? def.name}`
}

/** 之後幾天內即將開始的考試週或寒暑假；沒有回傳 null。 */
export function upcomingPeriod(d: GameDate, within = 7): { name: string; days: number } | null {
  const now = periodOf(d.month, d.day)
  let cur = d
  for (let i = 1; i <= within; i++) {
    cur = nextDate(cur)
    const p = periodOf(cur.month, cur.day)
    if (p && p !== now) return { name: p.name, days: i }
  }
  return null
}
