import { DISTRICTS, type DistrictId } from '../data/districts'
import { BULK_BASE_MAX, BULK_MAX, BULK_MIN, BULK_REP_PER_CUP, BULK_SEGMENTS, FACTORY_DAYS, FACTORY_PERIODS, type FactoryDayType, type FactoryPeriod } from '../data/factory'
import type { DayType } from '../data/school'
import { nextDate, type GameDate } from './calendar'
import { dayTypeOf } from './school'
import type { Rng } from './scoring'

// 工業區的行事曆與團購：與 React 無關的純函式。

export function factoryPeriodOf(month: number, day: number): FactoryPeriod | undefined {
  const v = month * 100 + day
  return FACTORY_PERIODS.find((p) => v >= p.from[0] * 100 + p.from[1] && v <= p.to[0] * 100 + p.to[1])
}

/** 歲修、趕工期 > 週末 > 上工日。 */
export function factoryDayOf(d: GameDate): FactoryDayType {
  const p = factoryPeriodOf(d.month, d.day)
  if (p) return p.type
  return d.weekday === 0 || d.weekday === 6 ? 'holiday' : 'shift'
}

export function factoryLabel(d: GameDate): string {
  const def = FACTORY_DAYS[factoryDayOf(d)]
  return `${def.icon} ${factoryPeriodOf(d.month, d.day)?.name ?? def.name}`
}

/** 之後幾天內即將開始的趕工期或歲修。 */
export function upcomingFactoryPeriod(d: GameDate, within = 7): { name: string; days: number } | null {
  const now = factoryPeriodOf(d.month, d.day)
  let cur = d
  for (let i = 1; i <= within; i++) {
    cur = nextDate(cur)
    const p = factoryPeriodOf(cur.month, cur.day)
    if (p && p !== now) return { name: p.name, days: i }
  }
  return null
}

/** 事件判定用的日型：有校曆或廠區行事曆的地區才有。 */
export function eventDayType(districtId: DistrictId, d: GameDate): DayType | FactoryDayType | undefined {
  const district = DISTRICTS[districtId]
  if (district.schoolCalendar) return dayTypeOf(d)
  if (district.factoryCalendar) return factoryDayOf(d)
  return undefined
}

/** 這位客人一次買幾杯。chance 是依時段算好的基本揪團機率。 */
export function bulkQty(segmentId: string, chance: number, reputation: number, rng: Rng): number {
  const seg = BULK_SEGMENTS[segmentId]
  if (rng() >= chance * (seg?.chance ?? 1)) return 1
  const max = Math.min(BULK_MAX, BULK_BASE_MAX + Math.floor(reputation / BULK_REP_PER_CUP) + (seg?.extra ?? 0))
  return BULK_MIN + Math.floor(rng() * (max - BULK_MIN + 1))
}
