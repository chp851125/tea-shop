import { describe, expect, it } from 'vitest'
import { BASE_TEAS, INGREDIENTS, METHODS } from './ingredients'

const STAT_KEYS = ['sweet', 'sour', 'bitter', 'rich', 'aroma'] as const

describe('材料資料', () => {
  it('材料共 83 項、茶底 10 項、作法 3 項', () => {
    expect(INGREDIENTS.filter((i) => !i.district)).toHaveLength(83)
    expect(BASE_TEAS).toHaveLength(10)
    expect(METHODS).toHaveLength(3)
  })

  it('id 不重複（材料、茶底、作法各自及彼此之間）', () => {
    const ids = [...INGREDIENTS, ...BASE_TEAS, ...METHODS].map((x) => x.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('材料各等級數量為 25/21/22/10/5', () => {
    const counts = [1, 2, 3, 4, 5].map((lv) => INGREDIENTS.filter((i) => !i.district && i.level === lv).length)
    expect(counts).toEqual([25, 21, 22, 10, 5])
  })

  it('材料與茶底的五項數值皆為 0–5 整數', () => {
    for (const x of [...INGREDIENTS, ...BASE_TEAS]) {
      for (const k of STAT_KEYS) {
        expect(Number.isInteger(x[k]), `${x.id}.${k}`).toBe(true)
        expect(x[k], `${x.id}.${k}`).toBeGreaterThanOrEqual(0)
        expect(x[k], `${x.id}.${k}`).toBeLessThanOrEqual(5)
      }
    }
  })

  it('只有紅酒、白蘭地含酒', () => {
    const alcohol = INGREDIENTS.filter((i) => i.alcohol).map((i) => i.id)
    expect(alcohol.sort()).toEqual(['brandy', 'red_wine'])
  })

  it('季節月份合法，且限定材料為 5 項、盛產材料為 4 項', () => {
    for (const i of INGREDIENTS) {
      for (const m of [...(i.seasonMonths ?? []), ...(i.peakMonths ?? [])]) {
        expect(m).toBeGreaterThanOrEqual(1)
        expect(m).toBeLessThanOrEqual(12)
      }
    }
    expect(INGREDIENTS.filter((i) => i.seasonMonths).length).toBe(5)
    expect(INGREDIENTS.filter((i) => i.peakMonths).length).toBe(4)
  })

  it('開局可用：解鎖價為 0 的項目等級皆為 1', () => {
    for (const x of [...INGREDIENTS, ...BASE_TEAS, ...METHODS]) {
      if (x.unlockCost === 0) expect(x.level, x.id).toBe(1)
    }
  })

  it('冰沙、雪泡只能冰', () => {
    for (const m of METHODS.filter((m) => m.id !== 'normal')) {
      expect(m.allowIce).toBe(true)
      expect(m.allowHot).toBe(false)
    }
  })
})
