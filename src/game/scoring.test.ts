import { describe, expect, it } from 'vitest'
import { CUSTOMER_SEGMENTS } from '../data/customers'
import { INGREDIENTS } from '../data/ingredients'
import {
  drawTasters,
  drinkStats,
  hasAlcohol,
  jitterPrefs,
  makeTaster,
  pairingScore,
  tasteScore,
  type Recipe,
} from './scoring'

const r = (base: string, ids: string[], sugar: Recipe['sugar'] = 'none', methodId?: string): Recipe => ({
  baseTeaId: base,
  ingredients: ids.map((id) => ({ id, portion: 'normal' as const })),
  sugar,
  methodId,
})

/** 固定序列的假亂數 */
const seq = (...v: number[]) => {
  let i = 0
  return () => v[i++ % v.length]
}

describe('飲料數值', () => {
  it('茶底 + 材料 × 份量 + 糖度', () => {
    // 紅茶 (0,0,2,2,3) + 檸檬 (0,5,1,0,4) × 0.6 + 半糖 +2 甜
    const s = drinkStats({
      baseTeaId: 'black_tea',
      ingredients: [{ id: 'lemon', portion: 'less' }],
      sugar: 'half',
    })
    expect(s.sweet).toBeCloseTo(2)
    expect(s.sour).toBeCloseTo(3)
    expect(s.bitter).toBeCloseTo(2.6)
    expect(s.rich).toBeCloseTo(2)
    expect(s.aroma).toBeCloseTo(5.4)
  })

  it('份量「多」為 1.4 倍，各項限制在 0–10', () => {
    const s = drinkStats({
      baseTeaId: 'milk_tea',
      ingredients: [
        { id: 'honey', portion: 'more' },
        { id: 'condensed_milk', portion: 'more' },
      ],
      sugar: 'full',
    })
    expect(s.sweet).toBe(10)
    expect(s.rich).toBe(10) // 4 + 2.8 + 5.6 = 12.4，限制為 10
  })

  it('冰沙、雪泡濃 +1，一般作法不加', () => {
    expect(drinkStats(r('water', [], 'none', 'blended')).rich).toBe(1)
    expect(drinkStats(r('water', [], 'none', 'slush')).rich).toBe(1)
    expect(drinkStats(r('water', [], 'none', 'normal')).rich).toBe(0)
  })

  it('含酒判斷', () => {
    expect(hasAlcohol(r('water', ['red_wine']))).toBe(true)
    expect(hasAlcohol(r('water', ['lemon']))).toBe(false)
  })
})

describe('搭配', () => {
  it('無規則命中為基本 6', () => {
    expect(pairingScore(r('black_tea', []))).toBe(6)
    expect(pairingScore(r('black_tea', ['lemon']))).toBe(6)
  })

  it('指定組合：絕配 +3、地雷 −4', () => {
    expect(pairingScore(r('water', ['lemon', 'honey']))).toBe(9)
    expect(pairingScore(r('green_tea', ['passion_fruit']))).toBe(9) // 茶底也參與組合
    expect(pairingScore(r('water', ['lemon', 'fresh_milk']))).toBe(2) // 地雷，不再套 酸果+乳蛋 −3
    expect(pairingScore(r('water', ['garlic', 'mango']))).toBe(2)
    expect(pairingScore(r('water', ['garlic', 'watermelon']))).toBe(2)
  })

  it('分類規則：每條最多算一次', () => {
    expect(pairingScore(r('water', ['orange', 'mango']))).toBe(7) // 酸果+甜果
    expect(pairingScore(r('water', ['orange', 'mango', 'grape']))).toBe(7) // 兩對酸果+甜果，仍只 +1
    expect(pairingScore(r('water', ['orange', 'egg']))).toBe(3) // 酸果+乳蛋 −3
    expect(pairingScore(r('green_tea', ['chrysanthemum']))).toBe(7) // 花草+茶
    expect(pairingScore(r('water', ['chrysanthemum']))).toBe(6) // 水不算茶
    expect(pairingScore(r('milk_tea', ['aiyu']))).toBe(7) // 配料+奶茶
    expect(pairingScore(r('water', ['taro', 'egg']))).toBe(8) // 豆穀+乳蛋
  })

  it('限制在 0–10', () => {
    expect(pairingScore(r('water', ['tomato', 'fresh_milk']))).toBe(2)
    expect(pairingScore(r('green_tea', ['lemon', 'honey', 'passion_fruit', 'kumquat']))).toBe(10)
    expect(pairingScore(r('water', ['durian', 'red_wine', 'orange', 'egg']))).toBeGreaterThanOrEqual(0)
  })
})

describe('口味', () => {
  const stats = { sweet: 5, sour: 2, bitter: 0, rich: 4, aroma: 6 }
  it('完全吻合為 10，喜好「-」不計', () => {
    expect(tasteScore(stats, { sweet: 5, sour: 2, bitter: 0, rich: 4, aroma: 6 })).toBe(10)
    expect(tasteScore(stats, { sweet: 5, sour: null, bitter: 0, rich: 4, aroma: 6 })).toBe(10)
  })
  it('差距越大分數越低且不低於 0', () => {
    const near = tasteScore(stats, { sweet: 6, sour: 2, bitter: 0, rich: 4, aroma: 6 })
    const far = tasteScore(stats, { sweet: 10, sour: 10, bitter: 10, rich: 10, aroma: 0 })
    expect(near).toBeLessThan(10)
    expect(far).toBeLessThan(near)
    expect(far).toBeGreaterThanOrEqual(0)
  })
})

const GENERAL = CUSTOMER_SEGMENTS.filter((s) => !s.district)

describe('客群與抽取', () => {
  it('19 個客群、性別固定者符合規格', () => {
    expect(GENERAL).toHaveLength(19)
    const g = (id: string) => CUSTOMER_SEGMENTS.find((s) => s.id === id)?.gender
    for (const id of ['grandpa', 'ball_uncle', 'house_husband', 'new_dad']) expect(g(id)).toBe('male')
    for (const id of ['grandma', 'housewife', 'expectant_mom', 'yoga_auntie']) expect(g(id)).toBe('female')
    expect(GENERAL.filter((s) => s.gender === undefined)).toHaveLength(11)
  })

  it('只有小朋友、高中生、孕媽咪不點含酒飲料', () => {
    expect(GENERAL.filter((s) => s.noAlcohol).map((s) => s.id).sort()).toEqual([
      'expectant_mom',
      'high_schooler',
      'kid',
    ])
  })

  it('喜好浮動 ±1、限制 0–10、null 保持', () => {
    const base = { sweet: 0, sour: 10, bitter: null, rich: 5, aroma: 5 }
    for (const v of [0, 0.5, 0.99]) {
      const p = jitterPrefs(base, seq(v))
      expect(p.sweet).toBeGreaterThanOrEqual(0)
      expect(p.sweet).toBeLessThanOrEqual(1)
      expect(p.sour).toBeGreaterThanOrEqual(9)
      expect(p.sour).toBeLessThanOrEqual(10)
      expect(p.bitter).toBeNull()
      expect(Math.abs((p.rich as number) - 5)).toBeLessThanOrEqual(1)
    }
    expect(jitterPrefs(base, seq(0)).rich).toBe(4)
    expect(jitterPrefs(base, seq(0.5)).rich).toBe(5)
    expect(jitterPrefs(base, seq(0.99)).rich).toBe(6)
  })

  it('性別：固定者不變、未固定者依亂數男女各半', () => {
    const grandpa = CUSTOMER_SEGMENTS.find((s) => s.id === 'grandpa')!
    const kid = CUSTOMER_SEGMENTS.find((s) => s.id === 'kid')!
    expect(makeTaster(grandpa, seq(0.9)).gender).toBe('male')
    expect(makeTaster(kid, seq(0.1)).gender).toBe('male')
    expect(makeTaster(kid, seq(0.9)).gender).toBe('female')
  })

  it('每次抽 4 位不同客群；含酒時不會抽到未成年與孕媽咪', () => {
    let s = 12345
    const rng = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296)
    for (let i = 0; i < 300; i++) {
      const t = drawTasters(rng, false)
      expect(t).toHaveLength(4)
      expect(new Set(t.map((x) => x.segmentId)).size).toBe(4)
      const w = drawTasters(rng, true)
      expect(w).toHaveLength(4)
      for (const x of w) {
        expect(['kid', 'high_schooler', 'expectant_mom']).not.toContain(x.segmentId)
      }
    }
  })
})

describe('資料一致性', () => {
  it('搭配規則引用的材料 id 都存在', () => {
    const ids = new Set(INGREDIENTS.map((i) => i.id))
    for (const id of ['lemon', 'honey', 'kumquat', 'plum', 'strawberry', 'condensed_milk', 'mango', 'yogurt',
      'yeast_drink', 'brown_sugar', 'fresh_milk', 'boba', 'taro', 'red_bean', 'matcha', 'watermelon', 'sea_salt',
      'osmanthus', 'rose', 'lychee', 'caramel', 'pudding', 'longan', 'ginger', 'passion_fruit', 'tomato', 'durian',
      'red_wine', 'asparagus', 'garlic']) {
      expect(ids.has(id), id).toBe(true)
    }
  })
})
