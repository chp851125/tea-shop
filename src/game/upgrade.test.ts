import { describe, expect, it } from 'vitest'
import { DEFAULT_SERVICE_SEC, DEST_PER_FAME, START_FAME, START_REPUTATION } from '../data/business'
import { EQUIPMENT } from '../data/economy'
import { LEVEL_REQUIREMENTS, MAX_LEVEL } from '../data/levels'
import { EQUIPMENT_EFFECTS, FAME_DECAY_RATE, LEAK_PENALTY } from '../data/upgrade'
import { recruitChance, runDay, startDay, type DayConfig } from './day'
import { createDrink } from './drinks'
import { DEFAULT_MIX } from './mixing'
import { appraise, buildMenu } from './order'
import { newShop } from './shop'
import { checkLevelUp, equipmentEffects, equipmentTierText, levelUnlocks, nextFame, nextReputation, operatingMods } from './upgrade'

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

const ok = { monthRevenue: 1e9, fame: 1e9, reputation: 100, cleanliness: 100 }

describe('升級判定', () => {
  it('門檻達成才升一級，差一項都不行', () => {
    for (let lv = 1; lv < MAX_LEVEL; lv++) {
      const r = LEVEL_REQUIREMENTS[lv + 1]
      const need = { monthRevenue: r.monthRevenue, fame: r.fame, reputation: r.reputation, cleanliness: r.cleanliness ?? 0 }
      expect(checkLevelUp(lv, need)).toBe(lv + 1)
      expect(checkLevelUp(lv, { ...need, monthRevenue: need.monthRevenue - 1 })).toBeUndefined()
      expect(checkLevelUp(lv, { ...need, fame: need.fame - 1 })).toBeUndefined()
      expect(checkLevelUp(lv, { ...need, reputation: need.reputation - 1 })).toBeUndefined()
      if (r.cleanliness !== null) expect(checkLevelUp(lv, { ...need, cleanliness: r.cleanliness - 1 })).toBeUndefined()
    }
  })
  it('清潔度系統尚未做（null）時不擋升級；最高等級不再升', () => {
    expect(checkLevelUp(2, { ...ok, cleanliness: null })).toBe(3)
    expect(checkLevelUp(MAX_LEVEL, ok)).toBeUndefined()
  })
  it('一次最多升一級', () => {
    expect(checkLevelUp(1, ok)).toBe(2)
  })
})

describe('知名度與口碑成長', () => {
  it('賣越多知名度越高；沒賣出會衰減但不低於開局值', () => {
    expect(nextFame(100, { cups: 50 })).toBeGreaterThan(nextFame(100, { cups: 10 }))
    expect(nextFame(100, { cups: 0 })).toBeCloseTo(100 * (1 - FAME_DECAY_RATE))
    expect(nextFame(START_FAME, { cups: 0 })).toBe(START_FAME)
  })
  it('口碑朝平均評價靠近；高分上升、低分下降、沒賣出不變、限 0–100', () => {
    const day = { cups: 40, averageScore: 9, visitors: 50, abandoned: 0 }
    expect(nextReputation(START_REPUTATION, day)).toBeGreaterThan(START_REPUTATION)
    expect(nextReputation(80, { ...day, averageScore: 3 })).toBeLessThan(80)
    expect(nextReputation(50, { ...day, cups: 0 })).toBe(50)
    let r = 50
    for (let i = 0; i < 200; i++) r = nextReputation(r, { ...day, averageScore: 10 })
    expect(r).toBeLessThanOrEqual(100)
  })
  it('等太久離開的人多，口碑目標變低', () => {
    const day = { cups: 40, averageScore: 8, visitors: 60, abandoned: 0 }
    expect(nextReputation(60, { ...day, abandoned: 30 })).toBeLessThan(nextReputation(60, day))
  })
  it('穩定賣出高分飲料，再搭配較強的行銷，口碑與知名度一年內能走到 LV5 的門檻', () => {
    let fame = START_FAME
    let rep = START_REPUTATION
    for (let i = 0; i < 365; i++) {
      const cups = Math.round(20 + fame * DEST_PER_FAME) // 知名度越高客人越多
      fame = nextFame(fame, { cups }, 14) // 行銷帶來的知名度（網紅合作 + 看板約每天 12 點）
      rep = nextReputation(rep, { cups, averageScore: 8.6, visitors: cups + 20, abandoned: 5 })
    }
    expect(fame).toBeGreaterThanOrEqual(LEVEL_REQUIREMENTS[5].fame)
    expect(rep).toBeGreaterThanOrEqual(LEVEL_REQUIREMENTS[5].reputation)
  })
})

describe('升級解鎖內容', () => {
  const text = (lv: number) => levelUnlocks(lv).flatMap((g) => [g.label, ...g.items]).join(' ')
  it('LV2：4 樣料、奶茶、設備第 2 階', () => {
    const t = text(2)
    expect(t).toContain('奶茶')
    expect(t).toContain('每杯最多 4 樣材料')
    expect(t).toContain('調配槽 第 2 階')
    expect(t).toContain('制服 第 2 階')
  })
  it('LV4：5 樣料、冰沙、設備第 3 階、第 2 位搖杯；LV5：雪泡、第 2 位點單', () => {
    expect(text(4)).toContain('每杯最多 5 樣材料')
    expect(text(4)).toContain('冰沙')
    expect(text(4)).toContain('搖杯機 第 3 階')
    expect(text(4)).toContain('第 2 位搖杯')
    expect(text(5)).toContain('雪泡')
    expect(text(5)).toContain('第 2 位點單')
    expect(text(5)).toContain('制服 第 5 階')
  })
  it('每一級的解鎖內容都不是空的', () => {
    for (let lv = 2; lv <= MAX_LEVEL; lv++) expect(levelUnlocks(lv).length).toBeGreaterThan(0)
  })
})

describe('設備效果', () => {
  it('效果資料的階數與設備階數一致', () => {
    const count = (id: string) => EQUIPMENT.find((e) => e.id === id)!.tiers.length
    for (const [id, table] of Object.entries(EQUIPMENT_EFFECTS)) {
      for (const arr of Object.values(table)) expect(arr.length).toBe(count(id))
    }
  })
  it('全部第 1 階：出杯秒數等於開局預設', () => {
    expect(equipmentEffects({}).serviceSec).toBe(DEFAULT_SERVICE_SEC)
    expect(equipmentEffects({}).charm).toBe(0)
  })
  it('每升一階都更好：出杯更快、浮動更小、漏杯更少、魅力更高', () => {
    const e = (tier: number, id: string) => equipmentEffects({ [id]: tier })
    for (const id of ['shaker', 'sealer', 'register']) expect(e(2, id).serviceSec).toBeLessThan(e(1, id).serviceSec)
    for (const id of ['shaker', 'sealer', 'register']) expect(e(3, id).serviceSec).toBeLessThan(e(2, id).serviceSec)
    expect(e(2, 'mixer').tasteNoise).toBeLessThan(e(1, 'mixer').tasteNoise)
    expect(e(3, 'mixer').tasteNoise).toBeLessThan(e(2, 'mixer').tasteNoise)
    expect(e(3, 'shaker').tasteBonus).toBeGreaterThan(e(1, 'shaker').tasteBonus)
    expect(e(3, 'sealer').leakChance).toBeLessThan(e(1, 'sealer').leakChance)
    expect(e(5, 'uniform').charm).toBeGreaterThan(e(4, 'uniform').charm)
    expect(e(5, 'uniform').joinBonus).toBeGreaterThan(e(1, 'uniform').joinBonus)
  })
  it('階數超出範圍時取最高階，不會壞掉', () => {
    expect(equipmentEffects({ mixer: 99 }).tasteNoise).toBe(EQUIPMENT_EFFECTS.mixer.tasteNoise[2])
  })
  it('商店顯示用的文字每階都有', () => {
    for (const e of EQUIPMENT) for (let t = 1; t <= e.tiers.length; t++) expect(equipmentTierText(e.id, t)).not.toBe('')
  })
  it('operatingMods 把設備與道具加成合併', () => {
    const sh = { ...newShop(1, () => 0.5), equipment: { uniform: 3 }, items: { lucky_cat: 1 } }
    const m = operatingMods(sh)
    expect(m.charm).toBe(2)
    expect(m.joinBonus).toBeCloseTo(0.02 + 0.02)
  })
})

describe('設備在營業中的實際效果', () => {
  const drink = { ...createDrink('d1', '檸檬紅茶', 30, { ...DEFAULT_MIX, baseTeaId: 'black_tea', ingredients: [{ id: 'lemon', portion: 'normal' as const }] }), listed: true }
  const cfg = (over: Partial<DayConfig>): DayConfig => ({
    districtId: 'residential', month: 5, weather: 'sunny', level: 1, fame: 300, reputation: 50,
    drinks: [drink], regulars: [], nextRegularId: 1, ...over,
  })
  const run = (over: Partial<DayConfig>, seed = 7) => runDay(startDay(cfg(over), seeded(seed)), seeded(seed + 1))

  it('出杯越快，同一天賣得越多', () => {
    // 客人多到排隊（知名度高、出杯很慢）時，出杯速度才是瓶頸
    const slow = run({ serviceSec: 180, fame: 900 }).orders.length
    const fast = run({ serviceSec: 90, fame: 900 }).orders.length
    expect(fast).toBeGreaterThan(slow)
  })
  it('漏杯機率 100%：每筆都漏杯、有負評，且總評比沒漏杯的低', () => {
    const leak = run({ leakChance: 1 })
    expect(leak.orders.length).toBeGreaterThan(0)
    expect(leak.orders.every((o) => o.leaked)).toBe(true)
    const avg = (xs: { overall: number }[]) => xs.reduce((a, o) => a + o.overall, 0) / xs.length
    const clean = run({ leakChance: 0 })
    expect(clean.orders.some((o) => o.leaked)).toBe(false)
    expect(avg(clean.orders) - avg(leak.orders)).toBeGreaterThan(LEAK_PENALTY * 0.5)
  })
  it('沒設定設備效果時行為與以前相同（不浮動、不漏杯）', () => {
    expect(run({}).orders.some((o) => o.leaked)).toBe(false)
  })
  it('口感加成與浮動只影響非經典配方的口味分', () => {
    const [entry] = buildMenu([drink], 1, 5)
    const prefs = { sweet: 5, sour: 5, bitter: 5, rich: 5, aroma: 5 }
    const base = appraise(entry, 'student', prefs, 26, 0).taste
    expect(appraise(entry, 'student', prefs, 26, 0, undefined, -1).taste).toBeCloseTo(Math.max(0, base - 1))
    expect(appraise(entry, 'student', prefs, 26, 0, undefined, 20).taste).toBe(10)
    const classic = { ...entry, classic: true }
    expect(appraise(classic, 'student', prefs, 26, 0, undefined, -5).taste).toBe(10)
  })
  it('設定浮動時，同一天各筆的口味分會不同；沒設定則不會多出隨機', () => {
    const tastes = (noise: number) => new Set(run({ tasteNoise: noise }).orders.map((o) => `${o.segmentId}:${o.taste}`)).size
    expect(tastes(3)).toBeGreaterThanOrEqual(tastes(0))
  })
  it('魅力越高招攬成功率越高', () => {
    expect(recruitChance(100, 50, 4)).toBeGreaterThan(recruitChance(100, 50, 0))
  })
})
