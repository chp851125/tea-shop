import { describe, expect, it } from 'vitest'
import { BASE_TEAS, INGREDIENTS, METHODS } from '../data/ingredients'
import { CLASSIC_RECIPES, MAX_INGREDIENTS_BY_LEVEL } from '../data/recipes'
import { CATEGORY_RULES, SPECIFIC_COMBOS } from '../data/scoring'
import { matchClassic, recipeKey } from './recipes'
import { keysOf, matches, scoreRecipe, type Recipe } from './scoring'
import { CUSTOMER_SEGMENTS } from '../data/customers'

const BASE = new Map(BASE_TEAS.map((x) => [x.id, x]))
const ING = new Map(INGREDIENTS.map((x) => [x.id, x]))
const METHOD = new Map(METHODS.map((x) => [x.id, x]))

const toRecipe = (r: (typeof CLASSIC_RECIPES)[number], portion: 'less' | 'normal' | 'more' = 'normal'): Recipe => ({
  baseTeaId: r.baseTeaId,
  ingredients: r.ingredientIds.map((id) => ({ id, portion })),
  sugar: r.sugar,
  methodId: r.methodId,
})

describe('經典配方資料', () => {
  it('共 80 組，LV1–LV5 為 25/20/18/10/7', () => {
    expect(CLASSIC_RECIPES).toHaveLength(80)
    expect([1, 2, 3, 4, 5].map((lv) => CLASSIC_RECIPES.filter((r) => r.level === lv).length)).toEqual([25, 20, 18, 10, 7])
  })

  it('id 與名稱不重複，名稱為非空繁中', () => {
    expect(new Set(CLASSIC_RECIPES.map((r) => r.id)).size).toBe(80)
    expect(new Set(CLASSIC_RECIPES.map((r) => r.name)).size).toBe(80)
    for (const r of CLASSIC_RECIPES) expect(r.name, r.id).toMatch(/^[一-鿿]{2,10}$/)
  })

  it('組合不重複（茶底＋作法＋材料集合，不論糖度）', () => {
    const keys = CLASSIC_RECIPES.map((r) => recipeKey(r.baseTeaId, r.methodId, '', r.ingredientIds))
    expect(new Set(keys).size).toBe(80)
  })

  it('只用合法且該等級已可取得的茶底、材料、作法，材料數不超過上限', () => {
    for (const r of CLASSIC_RECIPES) {
      const base = BASE.get(r.baseTeaId)
      expect(base, `${r.id} 茶底`).toBeDefined()
      const method = METHOD.get(r.methodId ?? 'normal')
      expect(method, `${r.id} 作法`).toBeDefined()
      expect(new Set(r.ingredientIds).size, `${r.id} 材料重複`).toBe(r.ingredientIds.length)
      const levels = [base!.level, method!.level]
      for (const id of r.ingredientIds) {
        const ing = ING.get(id)
        expect(ing, `${r.id} 材料 ${id}`).toBeDefined()
        levels.push(ing!.level)
      }
      // 解鎖等級 = 用到的最高等級
      expect(Math.max(...levels), r.id).toBe(r.level)
      expect(r.ingredientIds.length, r.id).toBeGreaterThanOrEqual(1)
      expect(r.ingredientIds.length, r.id).toBeLessThanOrEqual(MAX_INGREDIENTS_BY_LEVEL[r.level])
      expect(['none', 'micro', 'half', 'less', 'full']).toContain(r.sugar)
    }
  })

  it('搭配地雷不得出現（無任何扣分的指定組合或分類規則）', () => {
    for (const r of CLASSIC_RECIPES) {
      const items = keysOf(toRecipe(r))
      for (let i = 0; i < items.length; i++)
        for (let j = i + 1; j < items.length; j++) {
          const hit = SPECIFIC_COMBOS.filter((rule) => matches(rule, items[i], items[j]))
          // 與計分一致：指定組合命中的配對，不再套用分類規則
          const rules = hit.length > 0 ? hit : CATEGORY_RULES.filter((rule) => matches(rule, items[i], items[j]))
          for (const rule of rules) expect(rule.delta, `${r.id} ${items[i][0]}+${items[j][0]}`).toBeGreaterThanOrEqual(0)
        }
    }
  })

  it('含酒配方存在（紅酒、白蘭地各有經典配方）', () => {
    const alcohol = CLASSIC_RECIPES.filter((r) => r.ingredientIds.some((id) => ING.get(id)!.alcohol))
    expect(alcohol.map((r) => r.id)).toEqual(['c62', 'c77'])
  })
})

describe('經典配方判定', () => {
  it('每組配方原樣命中，份量不限', () => {
    for (const r of CLASSIC_RECIPES) {
      for (const portion of ['less', 'normal', 'more'] as const) {
        expect(matchClassic(toRecipe(r, portion))?.id, r.id).toBe(r.id)
      }
    }
  })

  it('材料順序不影響命中', () => {
    const r = CLASSIC_RECIPES.find((x) => x.ingredientIds.length >= 3)!
    const rec = toRecipe(r)
    expect(matchClassic({ ...rec, ingredients: [...rec.ingredients].reverse() })?.id).toBe(r.id)
  })

  it('茶底、材料、作法、糖度任一不同即不命中', () => {
    const r = CLASSIC_RECIPES.find((x) => x.id === 'c47')! // 水 + 芒果 + 優格，少糖
    const rec = toRecipe(r)
    expect(matchClassic(rec)).toBeDefined()
    expect(matchClassic({ ...rec, baseTeaId: 'green_tea' })).toBeUndefined()
    expect(matchClassic({ ...rec, sugar: 'full' })).toBeUndefined()
    expect(matchClassic({ ...rec, methodId: 'blended' })).toBeUndefined()
    expect(matchClassic({ ...rec, ingredients: rec.ingredients.slice(0, 1) })).toBeUndefined()
    expect(matchClassic({ ...rec, ingredients: [...rec.ingredients, { id: 'lemon', portion: 'normal' }] })).toBeUndefined()
  })

  it('作法省略等同「一般」', () => {
    const r = CLASSIC_RECIPES.find((x) => !x.methodId)!
    expect(matchClassic({ ...toRecipe(r), methodId: 'normal' })?.id).toBe(r.id)
  })

  it('命中時口味與搭配固定 10，不命中則照常計算', () => {
    const prefs = CUSTOMER_SEGMENTS[0].prefs
    const r = CLASSIC_RECIPES[0]
    expect(scoreRecipe(toRecipe(r), prefs)).toEqual({ taste: 10, pairing: 10, score: 10 })
    const other = scoreRecipe({ ...toRecipe(r), sugar: 'full' }, prefs)
    expect(other.pairing).not.toBe(10)
  })
})
