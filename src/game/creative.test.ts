import { describe, expect, it } from 'vitest'
import { SPECIFIC_COMBOS } from '../data/scoring'
import { checkCreative, ingredientDiff, minClassicDiff, rareGreatCombos, RARE_GREAT_RULES } from './creative'
import { createDrink, type Drink } from './drinks'
import { DEFAULT_MIX, type MixState } from './mixing'
import { toRecipe } from './mixing'

const ings = (...ids: string[]) => ids.map((id) => ({ id, portion: 'normal' as const }))
const mk = (over: Partial<MixState>, ratings?: { avg: number; n: number }): Drink => {
  const d = createDrink('x', 'x', 40, { ...DEFAULT_MIX, ...over })
  return ratings ? { ...d, ratingSum: ratings.avg * ratings.n, ratingCount: ratings.n } : d
}

describe('創意獎判定', () => {
  it('材料差集計算', () => {
    expect(ingredientDiff(['a', 'b'], ['a', 'b'])).toBe(0)
    expect(ingredientDiff(['a', 'b'], ['a', 'c'])).toBe(2)
    expect(ingredientDiff(['a'], ['a', 'b', 'c'])).toBe(2)
  })

  it('有少見的絕配組合可用（資料檢查）', () => {
    console.log('少見絕配：', RARE_GREAT_RULES.map((i) => `${SPECIFIC_COMBOS[i].a}+${SPECIFIC_COMBOS[i].b}`).join('、'))
    expect(RARE_GREAT_RULES.length).toBeGreaterThan(0)
  })

  it('經典配方不能得創意獎', () => {
    const d = mk({ baseTeaId: 'water', ingredients: ings('lemon'), sugar: 'half' }, { avg: 9, n: 20 })
    const c = checkCreative(d)
    expect(c.notClassic).toBe(false)
    expect(c.ok).toBe(false)
  })

  it('評價不足 10 筆或平均低於 8，不算', () => {
    const base = { baseTeaId: 'water', ingredients: ings('brown_sugar', 'boba', 'carrot', 'egg'), sugar: 'half' as const }
    expect(checkCreative(mk(base, { avg: 9, n: 5 })).highAverage).toBe(false)
    expect(checkCreative(mk(base, { avg: 7.5, n: 30 })).highAverage).toBe(false)
    expect(checkCreative(mk(base, { avg: 8.2, n: 30 })).highAverage).toBe(true)
    expect(rareGreatCombos(toRecipe(mk(base).mix))).toBeGreaterThan(0)
  })

  it('全部符合才算；少一項就不算', () => {
    const ids = ['brown_sugar', 'boba', 'carrot', 'egg']
    const good = mk({ baseTeaId: 'water', ingredients: ings(...ids), sugar: 'half' }, { avg: 8.5, n: 20 })
    const c = checkCreative(good)
    console.log('創意測試配方', ids.join('+'), '與經典最小差', minClassicDiff(ids), c)
    expect(c.ok).toBe(true)
    expect(checkCreative({ ...good, ratingSum: 7 * 20 }).ok).toBe(false)
  })
})
