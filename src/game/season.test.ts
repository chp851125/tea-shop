import { describe, expect, it } from 'vitest'
import { createDrink, type Drink } from './drinks'
import { DEFAULT_MIX } from './mixing'
import { applySeason, drinkInSeason } from './season'

const mk = (id: string, ing: string, listed = true): Drink => ({
  ...createDrink(id, id, 40, { ...DEFAULT_MIX, baseTeaId: 'water', ingredients: [{ id: ing, portion: 'normal' }] }),
  listed,
})

describe('applySeason', () => {
  it('草莓限 12–3 月：4 月起自動下架、配方保留，其他飲料不受影響', () => {
    const r = applySeason([mk('a', 'strawberry'), mk('b', 'lemon')], 3, 4)
    expect(r.delisted.map((d) => d.id)).toEqual(['a'])
    expect(r.drinks.find((d) => d.id === 'a')?.listed).toBe(false)
    expect(r.drinks).toHaveLength(2)
    expect(r.drinks.find((d) => d.id === 'b')?.listed).toBe(true)
  })
  it('回到產季不會自動上架，只通知可再上架', () => {
    const r = applySeason([mk('a', 'strawberry', false)], 11, 12)
    expect(r.back.map((d) => d.id)).toEqual(['a'])
    expect(r.drinks[0].listed).toBe(false)
  })
  it('本來就下架的不重複通知；月份沒變不動作', () => {
    expect(applySeason([mk('a', 'strawberry', false)], 3, 4).delisted).toHaveLength(0)
    const same = applySeason([mk('a', 'strawberry')], 5, 5)
    expect(same.delisted).toHaveLength(0)
    expect(same.back).toHaveLength(0)
  })
  it('通知新進入盛產月份的材料', () => {
    expect(applySeason([], 4, 5).peak).toEqual(expect.arrayContaining(['西瓜', '芒果']))
    expect(applySeason([], 5, 6).peak).not.toContain('西瓜')
  })
  it('drinkInSeason', () => {
    expect(drinkInSeason(mk('a', 'strawberry'), 1)).toBe(true)
    expect(drinkInSeason(mk('a', 'strawberry'), 7)).toBe(false)
  })
})
