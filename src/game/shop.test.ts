import { describe, expect, it } from 'vitest'
import { CUSTOMER_SEGMENTS } from '../data/customers'
import { EQUIPMENT, SHOP_GOODS_MAX, SHOP_GOODS_MIN, SHOP_ITEMS, SURVEY_COST, SURVEY_REVEAL_COUNT } from '../data/economy'
import { INGREDIENTS } from '../data/ingredients'
import { recruitChance, joinChance } from './day'
import { newWallet } from './finance'
import { DEFAULT_MIX, goodsKey, ingredientLock, sanitize } from './mixing'
import {
  ALL_GOODS,
  backpack,
  consumeBuffs,
  dayModifiers,
  itemReady,
  useItem,
  TASTE_KEYS,
  buyEquipment,
  buyGoods,
  buyItem,
  districtSegments,
  equipmentTier,
  newShop,
  rollStock,
  runSurvey,
  unlockedSet,
  visibleGoods,
  visibleItems,
  type ShopState,
} from './shop'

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

const empty = (stock: ShopState['stock']): ShopState => ({ unlocked: [], items: {}, buffs: [], equipment: {}, stock, survey: {} })

describe('素材上架', () => {
  it('每天 5–7 樣，且都已達等級、沒有重複', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const st = rollStock(1, 3, [], seeded(seed))
      expect(st.goods.length).toBeGreaterThanOrEqual(SHOP_GOODS_MIN)
      expect(st.goods.length).toBeLessThanOrEqual(SHOP_GOODS_MAX)
      expect(new Set(st.goods).size).toBe(st.goods.length)
      for (const k of st.goods) expect(ALL_GOODS.find((g) => g.key === k)!.level).toBeLessThanOrEqual(3)
    }
  })

  it('買過的不再出現', () => {
    const owned = ALL_GOODS.filter((g) => g.level <= 2).slice(0, 10).map((g) => g.key)
    for (let seed = 1; seed <= 30; seed++) {
      const st = rollStock(2, 2, owned, seeded(seed))
      expect(st.goods.some((k) => owned.includes(k))).toBe(false)
    }
  })

  it('候選不足 5 樣時全部列出', () => {
    const lv1 = ALL_GOODS.filter((g) => g.level <= 1 && !g.district).map((g) => g.key)
    const owned = lv1.slice(0, lv1.length - 3)
    const st = rollStock(9, 1, owned, seeded(1))
    expect(st.goods.sort()).toEqual(lv1.slice(lv1.length - 3).sort())
  })

  it('全買完時是空清單', () => {
    expect(rollStock(1, 5, ALL_GOODS.map((g) => g.key), seeded(1)).goods).toEqual([])
  })

  it('不會上架高於店鋪等級的素材與道具', () => {
    const st = rollStock(1, 1, [], seeded(3))
    expect(visibleGoods({ ...empty(st) }, 1).every((g) => g.level <= 1)).toBe(true)
    expect(visibleItems({ ...empty({ ...st, items: ['lucky_cat'] }) }, 1)).toEqual([])
  })

  it('開局三樣料（解鎖價 0）不進商店', () => {
    expect(ALL_GOODS.some((g) => g.price === 0)).toBe(false)
    expect(INGREDIENTS.filter((i) => i.unlockCost === 0)).toHaveLength(3)
  })
})

describe('購買素材', () => {
  const stock = { day: 1, goods: [goodsKey('ingredient', 'grape'), goodsKey('ingredient', 'mango')], items: ['energy_drink'] }
  const shop = empty(stock)

  it('扣款並永久解鎖，之後不再陳列', () => {
    const r = buyGoods(newWallet(5000), shop, 1, goodsKey('ingredient', 'grape'))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.wallet.cash).toBe(5000 - 3000)
    expect(r.shop.unlocked).toContain(goodsKey('ingredient', 'grape'))
    expect(visibleGoods(r.shop, 1).map((g) => g.id)).toEqual(['mango'])
  })

  it('現金不足、沒上架的都買不到', () => {
    expect(buyGoods(newWallet(100), shop, 1, goodsKey('ingredient', 'grape')).ok).toBe(false)
    expect(buyGoods(newWallet(99999), shop, 1, goodsKey('ingredient', 'lemon')).ok).toBe(false)
  })

  it('沒買的素材不能用，買了才能用', () => {
    const grape = INGREDIENTS.find((i) => i.id === 'grape')!
    expect(ingredientLock(grape, 1, 5, new Set())).toBe('shop')
    expect(ingredientLock(grape, 1, 5, new Set([goodsKey('ingredient', 'grape')]))).toBeUndefined()
    // 開局就有的不用買
    expect(ingredientLock(INGREDIENTS.find((i) => i.id === 'lemon')!, 1, 5, new Set())).toBeUndefined()
    // 沒傳 unlocked 時只看等級（舊行為）
    expect(ingredientLock(grape, 1, 5)).toBeUndefined()
  })

  it('sanitize 會移除沒買的材料與茶底', () => {
    const mix = { ...DEFAULT_MIX, baseTeaId: 'oolong', ingredients: [{ id: 'grape', portion: 'normal' as const }, { id: 'lemon', portion: 'normal' as const }] }
    const bought = sanitize(mix, 2, 5, unlockedSet({ ...shop, unlocked: [goodsKey('ingredient', 'grape'), goodsKey('baseTea', 'oolong')] }))
    expect(bought.baseTeaId).toBe('oolong')
    expect(bought.ingredients.map((i) => i.id)).toEqual(['grape', 'lemon'])
    const none = sanitize(mix, 2, 5, new Set())
    expect(none.baseTeaId).toBe(DEFAULT_MIX.baseTeaId)
    expect(none.ingredients.map((i) => i.id)).toEqual(['lemon'])
  })
})

describe('道具', () => {
  const shop = empty({ day: 1, goods: [], items: ['energy_drink'] })
  it('可重複購買，累加持有數', () => {
    const a = buyItem(newWallet(500), shop, 1, 'energy_drink')
    expect(a.ok).toBe(true)
    if (!a.ok) return
    const b = buyItem(a.wallet, a.shop, 1, 'energy_drink')
    expect(b.ok).toBe(true)
    if (!b.ok) return
    expect(b.shop.items.energy_drink).toBe(2)
    expect(b.wallet.cash).toBe(500 - 120)
  })
  it('沒上架或錢不夠不能買', () => {
    expect(buyItem(newWallet(500), shop, 1, 'flyer_pack').ok).toBe(false)
    expect(buyItem(newWallet(10), shop, 1, 'energy_drink').ok).toBe(false)
  })
  it('各道具是否出現隨機，不保證出現', () => {
    const counts = Array.from({ length: 200 }, (_, i) => rollStock(1, 3, [], seeded(i + 1)).items.length)
    expect(counts.some((n) => n === 0)).toBe(true)
    expect(counts.some((n) => n > 0)).toBe(true)
  })
})

describe('設備', () => {
  const shop = newShop(1, seeded(1))
  it('開局第 1 階；2 階需 LV2', () => {
    expect(equipmentTier(shop, 'mixer')).toBe(1)
    const lv1 = buyEquipment(newWallet(99999), shop, 1, 'mixer')
    expect(lv1.ok).toBe(false)
    const lv2 = buyEquipment(newWallet(99999), shop, 2, 'mixer')
    expect(lv2.ok).toBe(true)
    if (!lv2.ok) return
    expect(equipmentTier(lv2.shop, 'mixer')).toBe(2)
    // 3 階需 LV4
    expect(buyEquipment(lv2.wallet, lv2.shop, 3, 'mixer').ok).toBe(false)
    expect(buyEquipment(lv2.wallet, lv2.shop, 4, 'mixer').ok).toBe(true)
  })
  it('制服共 5 階，每個店鋪等級一階，最高階不能再買', () => {
    const uniform = EQUIPMENT.find((e) => e.id === 'uniform')!
    expect(uniform.tiers.map((t) => t.level)).toEqual([1, 2, 3, 4, 5])
    let w = newWallet(999999)
    let s = shop
    for (let lv = 2; lv <= 5; lv++) {
      const r = buyEquipment(w, s, lv, 'uniform')
      expect(r.ok).toBe(true)
      if (!r.ok) return
      w = r.wallet
      s = r.shop
    }
    expect(equipmentTier(s, 'uniform')).toBe(5)
    expect(buyEquipment(w, s, 5, 'uniform').ok).toBe(false)
  })
  it('錢不夠不能買', () => {
    expect(buyEquipment(newWallet(10), shop, 2, 'mixer').ok).toBe(false)
  })
})

describe('付費市調', () => {
  const shop = empty({ day: 1, goods: [], items: [] })
  it('扣款並揭露指定數量、尚未知道的項目', () => {
    const r = runSurvey(newWallet(1000), shop, 'kid', seeded(5))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.wallet.cash).toBe(1000 - SURVEY_COST)
    expect(r.shop.survey.kid).toHaveLength(SURVEY_REVEAL_COUNT)
    const r2 = runSurvey(r.wallet, r.shop, 'kid', seeded(6))
    if (!r2.ok) throw new Error('應該成功')
    const all = r2.shop.survey.kid
    expect(all).toHaveLength(SURVEY_REVEAL_COUNT * 2)
    expect(new Set(all).size).toBe(all.length)
  })
  it('反覆市調最後會全部掌握，之後不能再做（不扣錢）', () => {
    let w = newWallet(10000)
    let s = shop
    for (let i = 0; i < 3; i++) {
      const r = runSurvey(w, s, 'engineer', seeded(i))
      if (!r.ok) throw new Error(r.error)
      w = r.wallet
      s = r.shop
    }
    expect([...s.survey.engineer].sort()).toEqual([...TASTE_KEYS].sort())
    expect(runSurvey(w, s, 'engineer', seeded(9)).ok).toBe(false)
  })
  it('現金不足或沒有該客群不能做', () => {
    expect(runSurvey(newWallet(SURVEY_COST - 1), shop, 'kid', seeded(1)).ok).toBe(false)
    expect(runSurvey(newWallet(1000), shop, 'nobody', seeded(1)).ok).toBe(false)
  })
  it('住宅區的客群都有權重', () => {
    expect(districtSegments('residential').length).toBe(CUSTOMER_SEGMENTS.filter((s) => !s.district).length)
  })
})

describe('道具資料', () => {
  it('約 15 種、id 不重複、涵蓋各類型', () => {
    expect(SHOP_ITEMS.length).toBeGreaterThanOrEqual(14)
    expect(new Set(SHOP_ITEMS.map((i) => i.id)).size).toBe(SHOP_ITEMS.length)
    for (const c of ['boost', 'rest', 'cure', 'attract', 'permanent'] as const) expect(SHOP_ITEMS.some((i) => i.category === c)).toBe(true)
  })
  it('永久道具少數、價格高、罕見、有持有上限', () => {
    const perm = SHOP_ITEMS.filter((i) => i.kind === 'permanent')
    const temp = SHOP_ITEMS.filter((i) => i.kind === 'temporary')
    expect(perm.length).toBeLessThanOrEqual(5)
    expect(Math.min(...perm.map((i) => i.price))).toBeGreaterThan(Math.max(...temp.map((i) => i.price)))
    for (const i of perm) {
      expect(i.maxOwned).toBeGreaterThan(0)
      expect(i.appearP ?? 1).toBeLessThan(0.2)
    }
  })
})

describe('背包與使用', () => {
  const base = empty({ day: 1, goods: [], items: [] })
  it('暫時道具使用後扣 1 個、記為待生效；開店時消耗', () => {
    const sh = { ...base, items: { flyer_pack: 2 } }
    const r = useItem(sh, 'flyer_pack')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.shop.items.flyer_pack).toBe(1)
    expect(r.shop.buffs).toEqual(['flyer_pack'])
    expect(dayModifiers(r.shop).recruitBonus).toBeCloseTo(0.05)
    expect(dayModifiers(consumeBuffs(r.shop)).recruitBonus).toBe(0)
    expect(backpack(r.shop).map((b) => b.item.id)).toEqual(['flyer_pack'])
  })
  it('沒持有、永久道具、尚未接上的（維護相關）、要對員工使用的，都不能用「待生效」使用，且不扣數量', () => {
    expect(useItem(base, 'flyer_pack').ok).toBe(false)
    expect(useItem({ ...base, items: { lucky_cat: 1 } }, 'lucky_cat').ok).toBe(false)
    const sh = { ...base, items: { energy_drink: 1, ice_pack: 1 } }
    expect(itemReady(SHOP_ITEMS.find((i) => i.id === 'ice_pack')!)).toBe(false)
    expect(useItem(sh, 'ice_pack').ok).toBe(false)
    // 提神飲已接上員工系統，但要在背包選員工後立刻生效，不走待生效
    expect(itemReady(SHOP_ITEMS.find((i) => i.id === 'energy_drink')!)).toBe(true)
    expect(useItem(sh, 'energy_drink').ok).toBe(false)
    expect(sh.items.energy_drink).toBe(1)
  })
  it('永久道具持有就生效，疊加；超過上限不能再買', () => {
    const sh = { ...base, items: { lucky_cat: 2, silver_bell: 1 } }
    const m = dayModifiers(sh)
    expect(m.joinBonus).toBeCloseTo(0.04)
    expect(m.recruitBonus).toBeCloseTo(0.03)
    const full = empty({ day: 1, goods: [], items: ['lucky_cat'] })
    const r = buyItem(newWallet(99999), { ...full, items: { lucky_cat: 3 } }, 3, 'lucky_cat')
    expect(r.ok).toBe(false)
  })
  it('加成確實影響招攬與排隊機率；沒有加成時與原本相同', () => {
    expect(recruitChance(10, 20, 0, 0.1)).toBeGreaterThan(recruitChance(10, 20))
    expect(joinChance(100, 0.05)).toBeGreaterThan(joinChance(100))
    expect(dayModifiers(base)).toEqual({ recruitBonus: 0, joinBonus: 0, trafficMult: 1 })
  })
  it('人流加成可疊加', () => {
    const m = dayModifiers({ ...base, buffs: ['street_banner', 'street_banner'] })
    expect(m.trafficMult).toBeCloseTo(1.21)
  })
})
