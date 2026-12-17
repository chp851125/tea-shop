import { describe, expect, it } from 'vitest'
import { CLASSIC_RECIPES } from '../data/recipes'
import { CUSTOMER_SEGMENTS } from '../data/customers'
import { discoverClassic, tasteDrink } from './tasting'
import type { Recipe } from './scoring'

const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}
const plain: Recipe = { baseTeaId: 'black_tea', ingredients: [{ id: 'lemon', portion: 'normal' }], sugar: 'less' }
const toRecipe = (r: (typeof CLASSIC_RECIPES)[number]): Recipe => ({
  baseTeaId: r.baseTeaId,
  ingredients: r.ingredientIds.map((id) => ({ id, portion: 'normal' as const })),
  sugar: r.sugar,
  methodId: r.methodId,
})

describe('試喝', () => {
  it('每次 4 位不同客群，皆有分數與評語', () => {
    for (let s = 1; s <= 50; s++) {
      const { entries } = tasteDrink(plain, seeded(s))
      expect(entries).toHaveLength(4)
      expect(new Set(entries.map((e) => e.segmentId)).size).toBe(4)
      for (const e of entries) {
        expect(e.comment.length).toBeGreaterThan(0)
        expect(e.result.score).toBeGreaterThanOrEqual(0)
        expect(e.result.score).toBeLessThanOrEqual(10)
      }
    }
  })

  it('含酒時不會抽到未成年與孕媽咪（noAlcohol 客群）', () => {
    const banned = new Set(CUSTOMER_SEGMENTS.filter((c) => c.noAlcohol).map((c) => c.id))
    expect(banned.has('kid') && banned.has('high_schooler') && banned.has('expectant_mom')).toBe(true)
    const wine = 'red_wine'
    const recipe: Recipe = { baseTeaId: 'black_tea', ingredients: [{ id: wine, portion: 'normal' }], sugar: 'half' }
    for (let s = 1; s <= 200; s++) {
      for (const e of tasteDrink(recipe, seeded(s)).entries) expect(banned.has(e.segmentId)).toBe(false)
    }
  })

  it('不含酒時 noAlcohol 客群有機會出現', () => {
    const seen = new Set<string>()
    for (let s = 1; s <= 200; s++) for (const e of tasteDrink(plain, seeded(s)).entries) seen.add(e.segmentId)
    expect(seen.has('kid')).toBe(true)
  })

  it('命中經典配方：回傳該配方，四人口味與搭配皆 10 分', () => {
    const c = CLASSIC_RECIPES[0]
    const out = tasteDrink(toRecipe(c), seeded(7))
    expect(out.classic?.id).toBe(c.id)
    for (const e of out.entries) expect(e.result.score).toBe(10)
  })

  it('未命中經典配方時 classic 為 undefined', () => {
    expect(tasteDrink(plain, seeded(1)).classic).toBeUndefined()
  })
})

describe('配方冊', () => {
  it('首次發現為新，重複不變', () => {
    const c = CLASSIC_RECIPES[0]
    const a = discoverClassic(new Set(), c)
    expect(a.isNew).toBe(true)
    expect(a.book.has(c.id)).toBe(true)
    const b = discoverClassic(a.book, c)
    expect(b.isNew).toBe(false)
    expect(b.book).toBe(a.book)
    expect(discoverClassic(a.book, undefined).isNew).toBe(false)
  })
})
