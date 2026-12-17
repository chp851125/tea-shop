import { describe, expect, it } from 'vitest'
import { DESCRIPTIONS } from '../data/descriptions'
import { BASE_TEAS, INGREDIENTS, METHODS } from '../data/ingredients'
import {
  DEFAULT_MIX,
  allowedTemperatures,
  availableBaseTeas,
  availableMethods,
  cupCost,
  ingredientLock,
  maxIngredients,
  sanitize,
  setMethod,
  toggleIngredient,
  type MixState,
} from './mixing'

const ing = (id: string) => INGREDIENTS.find((i) => i.id === id)!
const mix = (over: Partial<MixState>): MixState => ({ ...DEFAULT_MIX, ...over })

describe('說明資料', () => {
  it('每個茶底、材料、作法都有說明', () => {
    for (const x of [...BASE_TEAS, ...INGREDIENTS, ...METHODS]) {
      expect(DESCRIPTIONS[x.id]?.length, x.id).toBeGreaterThan(5)
    }
  })

  it('沒有多餘的說明', () => {
    const ids = new Set([...BASE_TEAS, ...INGREDIENTS, ...METHODS].map((x) => x.id))
    for (const k of Object.keys(DESCRIPTIONS)) expect(ids.has(k), k).toBe(true)
  })
})

describe('等級限制', () => {
  it('材料數上限：LV1 為 3，LV4 為 5', () => {
    expect(maxIngredients(1)).toBe(3)
    expect(maxIngredients(4)).toBe(5)
  })

  it('LV1 只有 LV1 茶底與一般作法；LV4 才有冰沙，LV5 才有雪泡', () => {
    expect(availableBaseTeas(1).every((t) => t.level === 1)).toBe(true)
    expect(availableMethods(1).map((m) => m.id)).toEqual(['normal'])
    expect(availableMethods(4).map((m) => m.id)).toEqual(['normal', 'blended'])
    expect(availableMethods(5)).toHaveLength(3)
  })

  it('材料依等級與產季鎖定', () => {
    expect(ingredientLock(ing('lemon'), 1, 1)).toBeUndefined()
    expect(ingredientLock(ing('pineapple'), 1, 5)).toBe('level')
    expect(ingredientLock(ing('strawberry'), 2, 7)).toBe('season')
    expect(ingredientLock(ing('strawberry'), 2, 1)).toBeUndefined()
  })

  it('超過材料數上限就不能再加；可移除', () => {
    let s = mix({})
    for (const id of ['lemon', 'orange', 'watermelon', 'grape']) s = toggleIngredient(s, id, 1)
    expect(s.ingredients.map((r) => r.id)).toEqual(['lemon', 'orange', 'watermelon'])
    s = toggleIngredient(s, 'orange', 1)
    expect(s.ingredients.map((r) => r.id)).toEqual(['lemon', 'watermelon'])
  })
})

describe('冰熱與作法', () => {
  it('冰沙、雪泡只能冰', () => {
    expect(allowedTemperatures('normal')).toEqual(['ice', 'hot'])
    expect(allowedTemperatures('blended')).toEqual(['ice'])
    expect(allowedTemperatures('slush')).toEqual(['ice'])
  })

  it('選熱飲後改冰沙，自動變成冰', () => {
    const s = setMethod(mix({ temperature: 'hot' }), 'blended')
    expect(s.temperature).toBe('ice')
  })
})

describe('降級後修正', () => {
  it('移除不可用的茶底、材料、作法，並裁到材料數上限', () => {
    const s = mix({
      baseTeaId: 'coffee',
      methodId: 'slush',
      temperature: 'ice',
      ingredients: [
        { id: 'lemon', portion: 'normal' },
        { id: 'pineapple', portion: 'normal' },
        { id: 'strawberry', portion: 'normal' },
      ],
    })
    const r = sanitize(s, 1, 7)
    expect(r.baseTeaId).toBe('black_tea')
    expect(r.methodId).toBe('normal')
    expect(r.ingredients.map((x) => x.id)).toEqual(['lemon'])
  })

  it('月份改變後，非產季的限定材料被移除', () => {
    const s = mix({ ingredients: [{ id: 'strawberry', portion: 'normal' }] })
    expect(sanitize(s, 2, 7).ingredients).toHaveLength(0)
    expect(sanitize(s, 2, 1).ingredients).toHaveLength(1)
  })
})

describe('每杯成本', () => {
  it('茶底 + 材料；份量縮放；盛產七折', () => {
    // 紅茶 3 + 芒果 9（盛產月 7）
    const s = mix({ ingredients: [{ id: 'mango', portion: 'normal' }] })
    expect(cupCost(s, 3)).toBeCloseTo(12)
    expect(cupCost(s, 7)).toBeCloseTo(3 + 9 * 0.7)
    expect(cupCost(mix({ ingredients: [{ id: 'mango', portion: 'more' }] }), 3)).toBeCloseTo(3 + 9 * 1.4)
    expect(cupCost(mix({ ingredients: [{ id: 'mango', portion: 'less' }] }), 3)).toBeCloseTo(3 + 9 * 0.6)
  })

  it('沒有材料時只算茶底', () => {
    expect(cupCost(mix({ baseTeaId: 'water' }), 1)).toBe(0)
  })
})
