import { describe, expect, it } from 'vitest'
import { TREND_ANNOUNCE_DAYS, TREND_CATEGORY_LEVEL, TREND_FIRST_QUIET_DAYS, TREND_MAX_DAYS, TREND_MIN_DAYS } from '../data/trends'
import { seeded } from './day.test'
import { advanceTrend, newTrend, runningTrend, trendPhase, type TrendState } from './trends'

const always = () => 0 // 一定中、挑第一個類別、最短天數

describe('流行風潮', () => {
  it('開局前幾天不會有風潮', () => {
    let s = newTrend()
    for (let d = 0; d < TREND_FIRST_QUIET_DAYS; d++) {
      const r = advanceTrend(s, d, 5, always)
      expect(r.events).toHaveLength(0)
      s = r.state
    }
    expect(s.active).toBeNull()
  })
  it('先預告，隔 TREND_ANNOUNCE_DAYS 天才開始，持續天數在範圍內', () => {
    const d0 = TREND_FIRST_QUIET_DAYS
    const r = advanceTrend(newTrend(), d0, 1, always)
    expect(r.events).toEqual([{ event: 'announce', category: 'juice' }])
    const t = r.state.active!
    expect(t.startDay).toBe(d0 + TREND_ANNOUNCE_DAYS)
    expect(t.endDay - t.startDay + 1).toBe(TREND_MIN_DAYS)
    expect(trendPhase(r.state, d0).kind).toBe('announced')
    expect(runningTrend(r.state, d0)).toBeUndefined()
    expect(runningTrend(r.state, t.startDay)).toBe('juice')
    expect(runningTrend(r.state, t.endDay)).toBe('juice')
    expect(runningTrend(r.state, t.endDay + 1)).toBeUndefined()
  })
  it('開始與結束各有事件；結束後有冷卻期', () => {
    let s: TrendState = { active: { category: 'tea', startDay: 20, endDay: 33 }, quietUntil: 0 }
    expect(advanceTrend(s, 20, 5, () => 0.99).events).toEqual([{ event: 'start', category: 'tea' }])
    const end = advanceTrend(s, 34, 5, () => 0)
    expect(end.events).toEqual([{ event: 'end', category: 'tea' }])
    expect(end.state.active).toBeNull()
    expect(end.state.quietUntil).toBeGreaterThan(34)
    s = end.state
    expect(advanceTrend(s, 35, 5, () => 0).events).toHaveLength(0)
  })
  it('只會抽到目前等級做得出來的類別，持續天數不超出上限', () => {
    const rng = seeded(7)
    for (let i = 0; i < 300; i++) {
      const r = advanceTrend({ active: null, quietUntil: 0 }, 50, 2, rng)
      const t = r.state.active
      if (!t) continue
      expect(TREND_CATEGORY_LEVEL[t.category]).toBeLessThanOrEqual(2)
      expect(t.endDay - t.startDay + 1).toBeLessThanOrEqual(TREND_MAX_DAYS)
    }
  })
  it('長期模擬：風潮不重疊，平均約隔二十多天出現', () => {
    const rng = seeded(11)
    let s = newTrend()
    let announces = 0
    for (let d = 0; d < 3000; d++) {
      const r = advanceTrend(s, d, 5, rng)
      announces += r.events.filter((e) => e.event === 'announce').length
      s = r.state
    }
    expect(announces).toBeGreaterThan(40)
    expect(announces).toBeLessThan(140)
  })
})
