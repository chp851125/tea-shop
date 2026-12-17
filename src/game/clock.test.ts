import { describe, expect, it } from 'vitest'
import { MAX_FRAME_REAL_SEC, SPEED_GAME_SEC, TICK_SEC } from '../data/business'
import { DAYS_IN_MONTH, nextDate, weekdayName } from './calendar'
import { effectiveSpeed, formatClock, isNight, stepsFor } from './clock'
import { startDay, tick } from './day'
import { createDrink } from './drinks'
import { DEFAULT_MIX } from './mixing'
import { START_FAME, START_REPUTATION } from '../data/business'

function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('夜晚與速度', () => {
  it('夏天入夜較晚、冬天較早；打烊後不算營業中的夜晚', () => {
    expect(isNight(7, 18)).toBe(false)
    expect(isNight(7, 19)).toBe(true)
    expect(isNight(12, 17)).toBe(true)
    expect(isNight(12, 16)).toBe(false)
    expect(isNight(7, 22)).toBe(false)
  })

  it('夜晚自動快速，天亮恢復玩家原本的設定', () => {
    const on = { active: true, month: 5 }
    expect(effectiveSpeed('normal', { ...on, hour: 12 })).toBe('normal')
    expect(effectiveSpeed('normal', { ...on, hour: 20 })).toBe('fast')
    expect(effectiveSpeed('normal', { ...on, hour: 10 })).toBe('normal')
    expect(effectiveSpeed('fast', { ...on, hour: 12 })).toBe('fast')
  })

  it('玩家暫停時夜晚也不會跑；離開營業畫面一律暫停', () => {
    expect(effectiveSpeed('paused', { active: true, month: 5, hour: 20 })).toBe('paused')
    expect(effectiveSpeed('fast', { active: false, month: 5, hour: 12 })).toBe('paused')
  })

  it('stepsFor：依速度換算步數，餘數保留；暫停不累積；單幀有上限', () => {
    const one = stepsFor(0, 0.2, 'normal')
    expect(one.steps).toBe(Math.floor((0.2 * SPEED_GAME_SEC.normal) / TICK_SEC))
    const a = stepsFor(0, 0.05, 'normal') // 4.5 遊戲秒，不足一步
    expect(a.steps).toBe(0)
    const b = stepsFor(a.carry, 0.07, 'normal') // 累積後 10.8
    expect(b.steps).toBe(1)
    expect(stepsFor(5, 1, 'paused')).toEqual({ steps: 0, carry: 0 })
    expect(stepsFor(0, 100, 'fast').steps).toBe(Math.floor((MAX_FRAME_REAL_SEC * SPEED_GAME_SEC.fast) / TICK_SEC))
    expect(stepsFor(0, 1, 'fast').steps).toBeGreaterThan(stepsFor(0, 0.1, 'normal').steps)
  })

  it('formatClock：營業秒數轉時間', () => {
    expect(formatClock(0)).toBe('10:00')
    expect(formatClock(3600 * 2 + 90)).toBe('12:01')
    expect(formatClock(3600 * 12)).toBe('22:00')
  })
})

describe('日曆', () => {
  it('星期逐日推進，月底進下個月，12 月進 1 月', () => {
    expect(nextDate({ month: 5, day: 3, weekday: 6 })).toEqual({ month: 5, day: 4, weekday: 0 })
    expect(nextDate({ month: 2, day: DAYS_IN_MONTH[1], weekday: 2 })).toEqual({ month: 3, day: 1, weekday: 3 })
    expect(nextDate({ month: 12, day: 31, weekday: 5 })).toEqual({ month: 1, day: 1, weekday: 6 })
  })
  it('weekdayName', () => {
    expect(weekdayName(0)).toBe('日')
    expect(weekdayName(6)).toBe('六')
  })
})

describe('營業畫面用的狀態', () => {
  const drinks = [
    { ...createDrink('d1', '紅茶', 30, { ...DEFAULT_MIX, baseTeaId: 'black_tea', ingredients: [] }), listed: true },
  ]
  const cfg = { districtId: 'residential' as const, month: 5, weather: 'sunny' as const, level: 1, fame: START_FAME, reputation: START_REPUTATION, drinks, regulars: [], nextRegularId: 1 }

  it('櫃檯客人與離開紀錄：服務中有 serving，沒買或等太久會留下 leaves', () => {
    const rng = seeded(7)
    const s = startDay({ ...cfg, fame: 400 }, rng)
    let sawServing = false
    for (let i = 0; i < 4320 && s.now < s.endSec; i++) {
      tick(s, rng)
      if (s.serving) {
        sawServing = true
        expect(s.serving.until).toBeGreaterThan(s.serving.startedAt)
        if (s.serving.bought) expect(s.orders.some((o) => o.customerId === s.serving!.customer.id)).toBe(true)
      }
    }
    expect(sawServing).toBe(true)
    expect(s.leaves.filter((l) => l.reason === 'abandon').length).toBe(s.stats.abandoned)
    expect(s.leaves.filter((l) => l.reason === 'noBuy').length).toBe(s.stats.noBuy)
    tick(s, rng)
    expect(s.serving).toBeNull()
  })
})
