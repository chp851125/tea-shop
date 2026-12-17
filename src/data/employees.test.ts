import { describe, expect, it } from 'vitest'
import { EMPLOYEES, STAFF_STATS, STAT_MAX, STAT_MIN, wageFromStats } from './employees'

const sum = (e: (typeof EMPLOYEES)[number]) => STAFF_STATS.reduce((s, k) => s + e.stats[k], 0)

describe('員工資料', () => {
  it('共 20 位，男女各 10', () => {
    expect(EMPLOYEES).toHaveLength(20)
    expect(EMPLOYEES.filter((e) => e.gender === 'male')).toHaveLength(10)
    expect(EMPLOYEES.filter((e) => e.gender === 'female')).toHaveLength(10)
  })

  it('id、名字不重複，id 為小寫英文與底線', () => {
    expect(new Set(EMPLOYEES.map((e) => e.id)).size).toBe(20)
    expect(new Set(EMPLOYEES.map((e) => e.name)).size).toBe(20)
    for (const e of EMPLOYEES) expect(e.id).toMatch(/^[a-z]+(_[a-z]+)*$/)
  })

  it('年齡為 16 歲以上整數，文字欄位皆有內容', () => {
    for (const e of EMPLOYEES) {
      expect(Number.isInteger(e.age) && e.age >= 16, e.id).toBe(true)
      expect(e.personality.length, e.id).toBeGreaterThan(0)
      expect(e.background.length, e.id).toBeGreaterThan(0)
      expect(e.appearance.length, e.id).toBeGreaterThan(0)
    }
  })

  it('六項能力皆為 1–10 整數', () => {
    for (const e of EMPLOYEES) {
      for (const k of STAFF_STATS) {
        expect(Number.isInteger(e.stats[k]), `${e.id}.${k}`).toBe(true)
        expect(e.stats[k], `${e.id}.${k}`).toBeGreaterThanOrEqual(STAT_MIN)
        expect(e.stats[k], `${e.id}.${k}`).toBeLessThanOrEqual(STAT_MAX)
      }
    }
  })

  it('期望薪水由能力總和決定，總和越高薪水越高', () => {
    for (const e of EMPLOYEES) expect(e.expectedWage, e.id).toBe(wageFromStats(e.stats))
    const sorted = [...EMPLOYEES].sort((a, b) => sum(a) - sum(b))
    for (let i = 1; i < sorted.length; i++) {
      if (sum(sorted[i]) > sum(sorted[i - 1])) {
        expect(sorted[i].expectedWage).toBeGreaterThan(sorted[i - 1].expectedWage)
      } else {
        expect(sorted[i].expectedWage).toBe(sorted[i - 1].expectedWage)
      }
    }
  })

  it('每人 3 個專屬問題，id 不重複、問題與回答皆有內容', () => {
    const ids = EMPLOYEES.flatMap((e) => e.questions.map((q) => q.id))
    expect(new Set(ids).size).toBe(60)
    expect(new Set(EMPLOYEES.flatMap((e) => e.questions.map((q) => q.ask + e.id))).size).toBe(60)
    for (const e of EMPLOYEES) {
      expect(e.questions, e.id).toHaveLength(3)
      for (const q of e.questions) {
        expect(q.ask.length, q.id).toBeGreaterThan(0)
        expect(q.reply.length, q.id).toBeGreaterThan(0)
      }
    }
  })

  it('每人至少 1 題有反問；反問有 3 個選項，合期望／普通／不合期望各 1', () => {
    for (const e of EMPLOYEES) {
      const withCounter = e.questions.filter((q) => q.counter)
      expect(withCounter.length, e.id).toBeGreaterThanOrEqual(1)
      for (const q of withCounter) {
        const c = q.counter!
        expect(c.ask.length, q.id).toBeGreaterThan(0)
        expect(c.options.map((o) => o.fit).sort(), q.id).toEqual(['bad', 'good', 'ok'])
        for (const o of c.options) expect(o.text.length, q.id).toBeGreaterThan(0)
      }
    }
  })

  it('合期望的選項不全排在同一個位置', () => {
    const positions = new Set<number>()
    for (const e of EMPLOYEES) {
      for (const q of e.questions) {
        if (q.counter) positions.add(q.counter.options.findIndex((o) => o.fit === 'good'))
      }
    }
    expect(positions.size).toBe(3)
  })
})
