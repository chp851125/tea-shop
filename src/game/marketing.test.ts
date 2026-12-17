import { describe, expect, it } from 'vitest'
import { MAINTENANCE, MARKETING, MAX_MARKETING } from '../data/marketing'
import { START_FAME, START_REPUTATION } from '../data/business'
import { DEFAULT_MIX } from './mixing'
import { createDrink } from './drinks'
import { startDay, runDay, type DayConfig } from './day'
import { netProfit } from './finance'
import {
  applyRepDelta, mergeMods, newPlan, nextCleanliness, nextHeat, overuseStrength, planCost, planEffects,
  toggleMaintenance, toggleMarketing, type Plan,
} from './marketing'
import { operatingMods } from './upgrade'
import { newShop } from './shop'
import { newGame } from './run'
import { parseSave, toSave } from './save'

/** 可重現的亂數（mulberry32）。 */
function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const must = (r: ReturnType<typeof toggleMarketing>): Plan => {
  if (!r.ok) throw new Error(r.error)
  return r.plan
}

describe('資料', () => {
  it('11 種行銷、8 種維護，id 不重複，每項都有說明與費用', () => {
    expect(MARKETING).toHaveLength(11)
    expect(MAINTENANCE).toHaveLength(8)
    for (const list of [MARKETING, MAINTENANCE]) {
      expect(new Set(list.map((m) => m.id)).size).toBe(list.length)
      for (const m of list) {
        expect(m.cost).toBeGreaterThan(0)
        expect(m.effect.length).toBeGreaterThan(0)
      }
    }
    for (const m of MARKETING) expect(m.side.length).toBeGreaterThan(0)
  })
})

describe('設定', () => {
  it('行銷最多同時 2 項，取消後可再選', () => {
    let p = must(toggleMarketing(newPlan(), 'flyer'))
    p = must(toggleMarketing(p, 'signboard'))
    expect(p.marketing).toHaveLength(MAX_MARKETING)
    expect(toggleMarketing(p, 'discount').ok).toBe(false)
    p = must(toggleMarketing(p, 'flyer'))
    expect(must(toggleMarketing(p, 'discount')).marketing).toEqual(['signboard', 'discount'])
  })
  it('維護不限數量；尚未接上的不能選；不存在的不能選', () => {
    let p = newPlan()
    for (const m of MAINTENANCE.filter((x) => x.ready)) p = must(toggleMaintenance(p, m.id))
    expect(p.maintenance.length).toBe(MAINTENANCE.filter((x) => x.ready).length)
    expect(toggleMaintenance(newPlan(), 'fire').ok).toBe(false)
    expect(toggleMaintenance(newPlan(), 'nope').ok).toBe(false)
    expect(toggleMarketing(newPlan(), 'nope').ok).toBe(false)
  })
  it('費用 = 選用項目每日費用加總', () => {
    let p = must(toggleMarketing(newPlan(), 'flyer'))
    p = must(toggleMaintenance(p, 'cleaning'))
    expect(planCost(p)).toBe(60 + 40)
    expect(planCost(newPlan())).toBe(0)
  })
})

describe('效果', () => {
  it('沒選時沒有任何效果', () => {
    const fx = planEffects(newPlan(), 'residential')
    expect(fx).toMatchObject({ joinBonus: 0, trafficMult: 1, priceMult: 1, fameGain: 0, cleanDelta: 0, patienceMult: 1 })
  })
  it('效果疊加：行銷的知名度、維護的清潔與耐心', () => {
    let p = must(toggleMarketing(newPlan(), 'online_ad'))
    p = must(toggleMarketing(p, 'influencer'))
    p = must(toggleMaintenance(p, 'cleaning'))
    p = must(toggleMaintenance(p, 'aircon'))
    const fx = planEffects(p, 'residential')
    expect(fx.fameGain).toBe(14)
    expect(fx.trafficMult).toBeCloseTo(1.1 * 1.25)
    expect(fx.patienceMult).toBeCloseTo(0.85 * 1.15)
    expect(fx.cleanDelta).toBeGreaterThan(0)
  })
  it('傳單弄髒門口：清潔度每日下降', () => {
    const fx = planEffects(must(toggleMarketing(newPlan(), 'flyer')), 'residential')
    expect(fx.cleanDelta).toBe(-3)
  })
  it('打折用太常：沒打折的日子價格分被看貴；打折當天不會', () => {
    const hot: Plan = { marketing: [], maintenance: [], heat: { discount: 3 } }
    expect(planEffects(hot, 'residential').priceBias).toBeCloseTo(0.15)
    expect(planEffects({ ...hot, marketing: ['discount'] }, 'residential').priceBias).toBe(0)
    expect(planEffects({ ...hot, heat: { discount: 1 } }, 'residential').priceBias).toBe(0)
  })
  it('宣傳車在住宅區用太常扣口碑，沒選就不扣', () => {
    const hot: Plan = { marketing: ['truck'], maintenance: [], heat: { truck: 3 } }
    const fx = planEffects(hot, 'residential')
    expect(fx.repDelta).toBeLessThan(0)
    expect(applyRepDelta(50, fx)).toBeLessThan(50)
    expect(applyRepDelta(1, fx)).toBe(0)
    expect(planEffects({ ...hot, marketing: [] }, 'residential').repDelta).toBe(0)
    expect(planEffects({ ...hot, heat: { truck: 0.5 } }, 'residential').repDelta).toBe(0)
  })
  it('副作用強度由 0 漸強到 1', () => {
    expect(overuseStrength(1, 1.5)).toBe(0)
    expect(overuseStrength(2, 1.5)).toBeCloseTo(0.5)
    expect(overuseStrength(5, 1.5)).toBe(1)
  })
})

describe('打烊後', () => {
  it('熱度：連用累積、停用衰減到清除', () => {
    let p = must(toggleMarketing(newPlan(), 'discount'))
    for (let i = 0; i < 3; i++) p = nextHeat(p)
    expect(p.heat.discount).toBeGreaterThan(2)
    p = must(toggleMarketing(p, 'discount'))
    for (let i = 0; i < 30; i++) p = nextHeat(p)
    expect(p.heat.discount).toBeUndefined()
  })
  it('清潔度：客人越多越髒、清潔維護回升、限 0–100', () => {
    const none = { cleanDelta: 0 }
    expect(nextCleanliness(50, 0, none)).toBeLessThan(50)
    expect(nextCleanliness(50, 100, none)).toBeLessThan(nextCleanliness(50, 10, none))
    const clean = planEffects(must(toggleMaintenance(newPlan(), 'cleaning')), 'residential')
    expect(nextCleanliness(50, 40, clean)).toBeGreaterThan(50)
    expect(nextCleanliness(99, 0, clean)).toBe(100)
    expect(nextCleanliness(0, 500, none)).toBe(0)
  })
  it('淨利扣掉行銷維護費', () => {
    expect(netProfit(500, 100, { salary: 60, rent: 50, promo: 40 })).toBe(250)
    expect(netProfit(500, 100, { salary: 60, rent: 50 })).toBe(290)
  })
})

// ---------- 接上營業 ----------

const drinks = [
  createDrink('d1', '紅茶', 30, { ...DEFAULT_MIX, baseTeaId: 'black_tea', ingredients: [], sugar: 'half' }),
].map((d) => ({ ...d, listed: true }))

function cfg(over: Partial<DayConfig> = {}): DayConfig {
  return { districtId: 'residential', month: 5, weather: 'sunny', level: 1, fame: START_FAME, reputation: START_REPUTATION, drinks, regulars: [], nextRegularId: 1, ...over }
}

function avg(n: number, over: Partial<DayConfig>, f: (s: ReturnType<typeof runDay>) => number): number {
  let t = 0
  for (let i = 0; i < n; i++) t += f(runDay(startDay(cfg(over), seeded(i + 1)), seeded(i + 1000)))
  return t / n
}

describe('接上營業', () => {
  it('打折：售價打八折，價目表的飲料不變', () => {
    const s = startDay(cfg({ priceMult: 0.8 }), seeded(1))
    expect(s.menu[0].drink.price).toBe(24)
    expect(drinks[0].price).toBe(30)
    expect(startDay(cfg(), seeded(1)).menu[0].drink.price).toBe(30)
  })
  it('網紅合作的人流比沒有行銷多', () => {
    const base = avg(20, {}, (s) => s.stats.passersby + s.stats.joinedFame)
    const boosted = avg(20, { trafficMult: 1.25 }, (s) => s.stats.passersby + s.stats.joinedFame)
    expect(boosted).toBeGreaterThan(base)
  })
  it('客群加成：小朋友權重提高後，小朋友變多', () => {
    const kids = (over: Partial<DayConfig>) =>
      avg(30, over, (s) => s.orders.filter((o) => o.segmentId === 'kid').length + s.leaves.filter((l) => l.segmentId === 'kid').length)
    expect(kids({ segmentBoost: { kid: 3 } })).toBeGreaterThan(kids({}))
  })
  it('耐心倍率：耐心變短會多趕走客人', () => {
    const lost = (over: Partial<DayConfig>) => avg(20, { fame: 200, ...over }, (s) => s.stats.abandoned)
    expect(lost({ patienceMult: 0.3 })).toBeGreaterThan(lost({}))
  })
  it('熟客喝膩倍率', () => {
    const regular = { id: 'r1', segmentId: 'housewife', name: '主婦', gender: 'female' as const, prefs: { sweet: 5, sour: 5, bitter: 5, rich: 5, aroma: 5 }, visits: 3, satisfaction: 9, bored: {}, unhappy: false }
    const bored = (m: number) => {
      const s = startDay(cfg({ regulars: [regular], boredMult: m, regularMult: 100 }), seeded(3))
      runDay(s, seeded(4))
      return s.regulars.find((r) => r.id === 'r1')?.bored.d1 ?? 0
    }
    expect(bored(2)).toBeGreaterThan(0)
    expect(bored(2)).toBeCloseTo(bored(1) * 2)
  })
  it('mergeMods：道具與設備的加成再疊上行銷維護', () => {
    const op = operatingMods(newShop(1, seeded(1)))
    const m = mergeMods(op, planEffects({ marketing: ['mascot'], maintenance: ['water'], heat: {} }, 'residential'))
    expect(m.joinBonus).toBeCloseTo(op.joinBonus + 0.04)
    expect(m.tasteBonus).toBeCloseTo(op.tasteBonus + 0.3)
    expect(m.segmentBoost?.kid).toBeGreaterThan(1)
  })
})

describe('存檔', () => {
  it('新局含清潔度與設定，經 JSON 來回後保留', () => {
    const g = newGame({ shopName: 'x', startMonth: 1, term: 'year' }, () => 0.5)
    const withPlan = { ...g, cleanliness: 71, plan: { marketing: ['flyer'], maintenance: ['cleaning'], heat: { flyer: 1.2 } } }
    const p = parseSave(JSON.parse(JSON.stringify(toSave(withPlan, 1))))
    expect(p?.cleanliness).toBe(71)
    expect(p?.plan.marketing).toEqual(['flyer'])
  })
  it('舊存檔沒有這兩欄就補開局值；壞資料視為損毀', () => {
    const g = toSave(newGame({ shopName: 'x', startMonth: 1, term: 'year' }, () => 0.5), 1) as unknown as Record<string, unknown>
    const { cleanliness: _c, plan: _p, ...old } = g
    const p = parseSave(old)
    expect(p?.cleanliness).toBe(50)
    expect(p?.plan).toEqual({ marketing: [], maintenance: [], heat: {} })
    expect(parseSave({ ...g, cleanliness: 101 })).toBeUndefined()
    expect(parseSave({ ...g, plan: { marketing: ['a', 'b', 'c'], maintenance: [], heat: {} } })).toBeUndefined()
    expect(parseSave({ ...g, plan: { marketing: ['nope'], maintenance: [], heat: {} } })).toBeUndefined()
    expect(parseSave({ ...g, plan: { marketing: [], maintenance: ['nope'], heat: {} } })).toBeUndefined()
  })
})
