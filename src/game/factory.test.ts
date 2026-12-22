import { describe, expect, it } from 'vitest'
import { CUSTOMER_SEGMENTS } from '../data/customers'
import { BULK_MAX, BULK_MIN, FACTORY_DAYS } from '../data/factory'
import { mulberry32 } from '../sim/balance'
import { cupsOf, runDay, startDay, type DayConfig } from './day'
import { createDrink, suggestedPrice, drinkCost } from './drinks'
import { newEvents, rollEvent } from './events'
import { bulkQty, factoryDayOf, upcomingFactoryPeriod } from './factory'
import { newHonors, settleDay } from './honors'
import { appendRecord, buildDayRecord } from './report'
import { drawTasters } from './scoring'
import { ALL_GOODS, rollStock } from './shop'

const date = (month: number, day: number, weekday = 1) => ({ month, day, weekday })

const base = createDrink('d1', '黑糖紅茶', 30, {
  baseTeaId: 'black_tea',
  ingredients: [{ id: 'brown_sugar', portion: 'more' }],
  sugar: 'full',
  methodId: 'normal',
  temperature: 'ice',
})
const drink = { ...base, listed: true, price: suggestedPrice(drinkCost(base, 5)) }

const config = (over: Partial<DayConfig> = {}): DayConfig => ({
  districtId: 'industrial',
  month: 5,
  day: 5,
  weekday: 1,
  weather: 'sunny',
  level: 1,
  fame: 100,
  reputation: 60,
  drinks: [drink],
  regulars: [],
  nextRegularId: 1,
  ...over,
})

const play = (over: Partial<DayConfig> = {}, seed = 1) => runDay(startDay(config(over), mulberry32(seed)), mulberry32(seed + 1))

describe('廠區行事曆', () => {
  it('歲修、趕工期 > 週末 > 上工日，且有預告', () => {
    expect(factoryDayOf(date(5, 5))).toBe('shift')
    expect(factoryDayOf(date(5, 9, 6))).toBe('holiday')
    expect(factoryDayOf(date(3, 14, 6))).toBe('overtime')
    expect(factoryDayOf(date(7, 15))).toBe('overhaul')
    expect(upcomingFactoryPeriod(date(3, 8))).toEqual({ name: '旺季趕工', days: 2 })
  })
  it('每種日型營業時段都有人流', () => {
    for (const def of Object.values(FACTORY_DAYS)) for (let h = 10; h < 22; h++) expect(def.hourMult[h]).toBeGreaterThan(0)
  })
})

describe('工業區營業', () => {
  it('團購杯數在範圍內', () => {
    const rng = mulberry32(9)
    for (let i = 0; i < 500; i++) {
      const q = bulkQty('line_lead', 1, 100, rng)
      expect(q).toBeGreaterThanOrEqual(BULK_MIN)
      expect(q).toBeLessThanOrEqual(BULK_MAX)
    }
    expect(bulkQty('forklift', 0, 100, rng)).toBe(1)
  })
  it('交接班時段人潮集中，有團購且結算照杯數算', () => {
    const s = play()
    const rec = buildDayRecord(s, { month: 5, day: 5, weekday: 1, weather: 'sunny' })
    expect(s.factoryDay).toBe('shift')
    expect(rec.cups).toBe(cupsOf(s.orders))
    expect(rec.cups).toBeGreaterThan(s.orders.length)
    expect(rec.revenue).toBe(s.orders.reduce((a, o) => a + o.price * (o.qty ?? 1), 0))
    expect(rec.rushCups! / rec.cups).toBeGreaterThan(0.5)
    expect(rec.bulkCups).toBeGreaterThan(0)
  })
  it('定價太高沒人揪團', () => {
    const s = play({ drinks: [{ ...drink, price: drink.price * 2 }] })
    expect(s.orders.every((o) => o.qty === undefined)).toBe(true)
  })
  it('其他地區沒有團購', () => {
    const s = play({ districtId: 'residential' })
    expect(s.factoryDay).toBeUndefined()
    expect(cupsOf(s.orders)).toBe(s.orders.length)
  })
})

describe('工業區限定內容', () => {
  it('專屬客群男女各半，只在工業區當試飲員', () => {
    const own = CUSTOMER_SEGMENTS.filter((s) => s.district === 'industrial')
    expect(own.filter((s) => s.gender === 'male')).toHaveLength(3)
    expect(own.filter((s) => s.gender === 'female')).toHaveLength(3)
    for (let i = 0; i < 50; i++) {
      for (const t of drawTasters(mulberry32(i), false)) expect(own.map((s) => s.id)).not.toContain(t.segmentId)
    }
  })
  it('限定材料只在工業區的商店出現', () => {
    const limited = ALL_GOODS.filter((g) => g.district === 'industrial').map((g) => g.key)
    expect(limited).toHaveLength(2)
    const others = ALL_GOODS.filter((g) => !g.district).map((g) => g.key)
    expect(rollStock(1, 5, others, mulberry32(1), 'industrial').goods.sort()).toEqual([...limited].sort())
    expect(rollStock(1, 5, others, mulberry32(1)).goods).toEqual([])
  })
  it('廠區事件只在工業區發生', () => {
    const roll = (districtId: 'industrial' | 'residential') => {
      const seen = new Set<string>()
      for (let i = 0; i < 3000; i++) {
        const r = rollEvent(newEvents(), { day: 30, month: 3, weather: 'sunny', level: 3, reputation: 60, hired: 1, districtId, dayType: 'shift' }, mulberry32(i))
        if (r.fresh) seen.add(r.fresh.id)
      }
      return seen
    }
    expect(roll('industrial').has('payday')).toBe(true)
    expect(roll('residential').has('payday')).toBe(false)
  })
  it('趕工期杯數與最大單累計進成就', () => {
    const day = play({ month: 3, day: 16 })
    const history = appendRecord([], buildDayRecord(day, { month: 3, day: 16, weekday: 1, weather: 'sunny' }))
    const r = settleDay(newHonors(), { districtId: 'industrial', history, drinks: [], staff: [], level: 1, fame: 10, reputation: 20, bookSize: 0 })
    expect(r.honors.factory?.overtimeCups).toBe(cupsOf(day.orders))
    expect(r.honors.factory?.bigOrder).toBe(Math.max(...day.orders.map((o) => o.qty ?? 1)))
  })
})
