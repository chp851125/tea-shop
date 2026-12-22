import { describe, expect, it } from 'vitest'
import { CUSTOMER_SEGMENTS } from '../data/customers'
import { DAY_TYPES, STUDENT_BUDGET } from '../data/school'
import { startDay, runDay, type DayConfig } from './day'
import { createDrink } from './drinks'
import { rollEvent, newEvents } from './events'
import { newHonors, settleDay } from './honors'
import { budgetOf, budgetScore } from './order'
import { appendRecord, buildDayRecord } from './report'
import { dayTypeOf, upcomingPeriod } from './school'
import { drawTasters } from './scoring'
import { ALL_GOODS, rollStock } from './shop'
import { mulberry32 } from '../sim/balance'

const date = (month: number, day: number, weekday = 1) => ({ month, day, weekday })

const base = createDrink('d1', '檸檬水', 30, {
  baseTeaId: 'water',
  ingredients: [{ id: 'lemon', portion: 'normal' }],
  sugar: 'half',
  methodId: 'normal',
  temperature: 'ice',
})
const drink = { ...base, listed: true }

const config = (over: Partial<DayConfig> = {}): DayConfig => ({
  districtId: 'school',
  month: 5,
  day: 5,
  weekday: 1,
  weather: 'sunny',
  level: 1,
  fame: 100,
  reputation: 50,
  drinks: [drink],
  regulars: [],
  nextRegularId: 1,
  ...over,
})

describe('校曆', () => {
  it('寒暑假 > 考試週 > 週末 > 上課日', () => {
    expect(dayTypeOf(date(5, 5))).toBe('classday')
    expect(dayTypeOf(date(5, 9, 6))).toBe('weekend')
    expect(dayTypeOf(date(4, 18, 6))).toBe('exam')
    expect(dayTypeOf(date(7, 15))).toBe('vacation')
    expect(dayTypeOf(date(1, 25))).toBe('vacation')
  })
  it('預告即將到來的考試週與寒暑假', () => {
    expect(upcomingPeriod(date(6, 29))).toEqual({ name: '暑假', days: 2 })
    expect(upcomingPeriod(date(5, 5))).toBeNull()
  })
  it('每種日型營業時段都有人流', () => {
    for (const def of Object.values(DAY_TYPES)) for (let h = 10; h < 22; h++) expect(def.hourMult[h]).toBeGreaterThan(0)
  })
})

describe('文教區營業', () => {
  it('放學時段的杯子有標記，寒假沒有；學生會結伴', () => {
    const classday = runDay(startDay(config(), mulberry32(1)), mulberry32(2))
    expect(classday.dayType).toBe('classday')
    expect(classday.orders.some((o) => o.rush)).toBe(true)
    expect(buildDayRecord(classday, { month: 5, day: 5, weekday: 1, weather: 'sunny' }).rushCups).toBeGreaterThan(0)
    const holiday = runDay(startDay(config({ month: 8 }), mulberry32(1)), mulberry32(2))
    expect(holiday.orders.every((o) => !o.rush)).toBe(true)
  })
  it('住宅區不受校曆影響', () => {
    const s = startDay(config({ districtId: 'residential' }), mulberry32(1))
    expect(s.dayType).toBeUndefined()
  })
  it('學生有零用錢上限，寒假提高；大人與其他地區沒有', () => {
    expect(budgetOf('school', 'high_schooler', 5, 5)).toBe(STUDENT_BUDGET.high_schooler)
    expect(budgetOf('school', 'high_schooler', 1, 25)!).toBeGreaterThan(STUDENT_BUDGET.high_schooler)
    expect(budgetOf('school', 'teacher')).toBeUndefined()
    expect(budgetOf('residential', 'high_schooler')).toBeUndefined()
    expect(budgetScore(60, 60)).toBe(10)
    expect(budgetScore(90, 60)).toBe(2)
  })
})

describe('文教區限定內容', () => {
  it('專屬客群男女各半，只在文教區當試飲員', () => {
    const own = CUSTOMER_SEGMENTS.filter((s) => s.district === 'school')
    expect(own.filter((s) => s.gender === 'male')).toHaveLength(own.filter((s) => s.gender === 'female').length)
    for (let i = 0; i < 50; i++) {
      for (const t of drawTasters(mulberry32(i), false)) expect(own.map((s) => s.id)).not.toContain(t.segmentId)
    }
  })
  it('限定材料只在文教區的商店出現', () => {
    const limited = ALL_GOODS.filter((g) => g.district === 'school').map((g) => g.key)
    expect(limited).toHaveLength(2)
    const others = ALL_GOODS.filter((g) => g.level <= 5 && !g.district).map((g) => g.key)
    expect(rollStock(1, 5, others, mulberry32(1), 'school').goods.sort()).toEqual([...limited].sort())
    expect(rollStock(1, 5, others, mulberry32(1)).goods).toEqual([])
  })
  it('校園事件只在文教區、符合日型時發生', () => {
    const roll = (districtId: 'school' | 'residential') => {
      const seen = new Set<string>()
      for (let i = 0; i < 2000; i++) {
        const r = rollEvent(newEvents(), { day: 30, month: 9, weather: 'sunny', level: 3, reputation: 60, hired: 1, districtId, dayType: 'classday' }, mulberry32(i))
        if (r.fresh) seen.add(r.fresh.id)
      }
      return seen
    }
    expect(roll('school').has('school_opening')).toBe(true)
    expect(roll('residential').has('school_opening')).toBe(false)
  })
  it('考試週杯數累計進成就', () => {
    const day = runDay(startDay(config({ month: 4, day: 15 }), mulberry32(3)), mulberry32(4))
    const history = appendRecord([], buildDayRecord(day, { month: 4, day: 15, weekday: 1, weather: 'sunny' }))
    const r = settleDay(newHonors(), { districtId: 'school', history, drinks: [], staff: [], level: 1, fame: 10, reputation: 20, bookSize: 0 })
    expect(day.orders.length).toBeGreaterThan(0)
    expect(r.honors.school?.examCups).toBe(day.orders.length)
  })
})
