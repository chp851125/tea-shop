import { describe, expect, it } from 'vitest'
import { LEVEL_REQUIREMENTS, TREND_DAYS } from '../data/levels'
import { appendRecord, buildDayRecord, currentMonthRevenue, drinkSales, levelProgress, topDrinks, trend, type DayRecord } from './report'
import { runDay, startDay, type DayConfig } from './day'
import { createDrink } from './drinks'
import { DEFAULT_MIX } from './mixing'

/** 可重現的亂數（mulberry32）。 */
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

const rec = (over: Partial<DayRecord> = {}): DayRecord => ({
  dayIndex: 1, monthIndex: 1, month: 5, day: 1, weekday: 1, weather: 'sunny',
  visitors: 10, cups: 8, revenue: 280, cost: 80, profit: 200, salary: 60, rent: 50, net: 90, margin: 200 / 280, averageScore: 7,
  abandoned: 1, noBuy: 1, perDrink: {}, ...over,
})

describe('日結算紀錄', () => {
  it('由模擬的一天算出的數字與訂單一致', () => {
    const drinks = [
      { ...createDrink('d1', '檸檬紅茶', 30, { ...DEFAULT_MIX, baseTeaId: 'black_tea', ingredients: [{ id: 'lemon', portion: 'normal' as const }] }), listed: true },
    ]
    const cfg: DayConfig = {
      districtId: 'residential', month: 5, weather: 'sunny', level: 1, fame: 10, reputation: 20,
      drinks, regulars: [], nextRegularId: 1,
    }
    const s = runDay(startDay(cfg, seeded(7)), seeded(8))
    const r = buildDayRecord(s, { month: 5, day: 3, weekday: 2, weather: 'sunny' })
    expect(r.cups).toBe(s.orders.length)
    expect(r.revenue).toBe(s.orders.reduce((a, o) => a + o.price, 0))
    expect(r.profit).toBe(r.revenue - r.cost)
    expect(r.visitors).toBeGreaterThanOrEqual(r.cups + r.abandoned + r.noBuy)
    expect(Object.values(r.perDrink).reduce((a, d) => a + d.cups, 0)).toBe(r.cups)
    expect(r.averageScore).toBeGreaterThan(0)
  })

  it('沒有營收時毛利率與平均評價為 0', () => {
    const cfg: DayConfig = {
      districtId: 'residential', month: 5, weather: 'sunny', level: 1, fame: 10, reputation: 20,
      drinks: [], regulars: [], nextRegularId: 1,
    }
    const s = startDay(cfg, seeded(1))
    const r = buildDayRecord(s, { month: 5, day: 1, weekday: 1, weather: 'sunny' })
    expect(r.margin).toBe(0)
    expect(r.averageScore).toBe(0)
  })
})

describe('歷史與當月營業額', () => {
  it('編號遞增；月份改變才換月', () => {
    let h: DayRecord[] = []
    const { dayIndex: _d, monthIndex: _m, ...base } = rec()
    h = appendRecord(h, { ...base, month: 5, revenue: 100 })
    h = appendRecord(h, { ...base, month: 5, revenue: 200 })
    h = appendRecord(h, { ...base, month: 6, revenue: 50 })
    expect(h.map((r) => [r.dayIndex, r.monthIndex])).toEqual([[1, 1], [2, 1], [3, 2]])
    expect(currentMonthRevenue(h)).toBe(50)
    expect(currentMonthRevenue(h.slice(0, 2))).toBe(300)
    expect(currentMonthRevenue([])).toBe(0)
  })
})

describe('銷量排行與統計', () => {
  it('前三名依杯數，同杯數看營收', () => {
    const top = topDrinks({
      a: { name: 'A', cups: 3, revenue: 90, scoreSum: 21 },
      b: { name: 'B', cups: 3, revenue: 120, scoreSum: 21 },
      c: { name: 'C', cups: 5, revenue: 50, scoreSum: 30 },
      d: { name: 'D', cups: 1, revenue: 10, scoreSum: 5 },
    })
    expect(top.map((t) => t.name)).toEqual(['C', 'B', 'A'])
  })

  it('趨勢只取最近 30 天；沒賣出的日子評價為 null', () => {
    const h = Array.from({ length: 40 }, (_, i) => rec({ dayIndex: i + 1, cups: i === 39 ? 0 : 5, revenue: i }))
    const t = trend(h)
    expect(t).toHaveLength(TREND_DAYS)
    expect(t[0].dayIndex).toBe(11)
    expect(t[t.length - 1].averageScore).toBeNull()
  })

  it('各飲料銷量跨天加總，並以最新名稱為準', () => {
    const h = [
      rec({ dayIndex: 1, perDrink: { d1: { name: '舊名', cups: 2, revenue: 60, scoreSum: 14 } } }),
      rec({ dayIndex: 2, perDrink: { d1: { name: '新名', cups: 3, revenue: 90, scoreSum: 12 }, d2: { name: 'B', cups: 1, revenue: 40, scoreSum: 9 } } }),
    ]
    const s = drinkSales(h)
    expect(s[0]).toMatchObject({ drinkId: 'd1', name: '新名', cups: 5, revenue: 150 })
    expect(s[0].averageScore).toBeCloseTo(26 / 5)
  })
})

describe('升級目標進度', () => {
  const st = { monthRevenue: 0, fame: 0, reputation: 0, cleanliness: null }
  it('LV1 的目標是 LV2 門檻', () => {
    const p = levelProgress(1, { ...st, monthRevenue: LEVEL_REQUIREMENTS[2].monthRevenue, fame: 100, reputation: 40 })
    expect(p.nextLevel).toBe(2)
    expect(p.items.map((i) => i.target)).toEqual([LEVEL_REQUIREMENTS[2].monthRevenue, 100, 40])
    expect(p.ready).toBe(true)
  })
  it('未達標不算 ready', () => {
    expect(levelProgress(1, { ...st, monthRevenue: LEVEL_REQUIREMENTS[2].monthRevenue - 1, fame: 100, reputation: 40 }).ready).toBe(false)
  })
  it('清潔度尚無系統時不擋升級，但會列出', () => {
    const p = levelProgress(2, { monthRevenue: LEVEL_REQUIREMENTS[3].monthRevenue, fame: 250, reputation: 55, cleanliness: null })
    expect(p.items.find((i) => i.key === 'cleanliness')?.done).toBeNull()
    expect(p.ready).toBe(true)
    expect(levelProgress(2, { monthRevenue: LEVEL_REQUIREMENTS[3].monthRevenue, fame: 250, reputation: 55, cleanliness: 10 }).ready).toBe(false)
  })
  it('最高等級沒有下一級', () => {
    expect(levelProgress(5, st).nextLevel).toBeNull()
  })
})
