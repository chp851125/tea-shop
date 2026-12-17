import { CUSTOMER_SEGMENTS, type TastePrefs } from '../data/customers'
import { DISTRICTS, type DistrictId } from '../data/districts'
import {
  EQUIPMENT,
  SHOP_GOODS_MAX,
  SHOP_GOODS_MIN,
  SHOP_ITEMS,
  SHOP_ITEM_APPEAR_P,
  SURVEY_COST,
  SURVEY_REVEAL_COUNT,
  type EquipmentDef,
  type ShopItem,
} from '../data/economy'
import { BASE_TEAS, INGREDIENTS, METHODS } from '../data/ingredients'
import { pay, type Wallet } from './finance'
import { goodsKey, type GoodsKind } from './mixing'
import type { Rng } from './scoring'

// 商店：素材（每天隨機上架）、道具（機率出現）、設備（固定清單）、付費市調。
// 全部是純函式；狀態可序列化（陣列與物件，沒有 Set），日後直接寫進存檔。

export type TasteKey = keyof TastePrefs
export const TASTE_KEYS: readonly TasteKey[] = ['sweet', 'sour', 'bitter', 'rich', 'aroma']

export interface Goods {
  key: string
  kind: GoodsKind
  id: string
  name: string
  level: number
  price: number
  seasonMonths?: readonly number[]
}

export interface ShopStock {
  /** 這份上架是給第幾個營業日的 */
  day: number
  goods: string[]
  items: string[]
}

export interface ShopState {
  /** 買過的素材（goodsKey） */
  unlocked: string[]
  /** 道具持有數量 */
  items: Record<string, number>
  /** 設備目前階數（沒列出 = 1） */
  equipment: Record<string, number>
  stock: ShopStock
  /** 市調已揭露的客群喜好（客群 id → 已揭露的項目） */
  survey: Record<string, TasteKey[]>
}

export type ShopResult = { ok: true; wallet: Wallet; shop: ShopState; message: string } | { ok: false; error: string }

const fail = (error: string): ShopResult => ({ ok: false, error })

/** 所有要花錢解鎖的素材（茶底、材料、作法；解鎖價 0 的開局就有，不進商店）。 */
export const ALL_GOODS: readonly Goods[] = [
  ...BASE_TEAS.filter((t) => t.unlockCost > 0).map((t): Goods => ({ key: goodsKey('baseTea', t.id), kind: 'baseTea', id: t.id, name: t.name, level: t.level, price: t.unlockCost })),
  ...INGREDIENTS.filter((i) => i.unlockCost > 0).map(
    (i): Goods => ({ key: goodsKey('ingredient', i.id), kind: 'ingredient', id: i.id, name: i.name, level: i.level, price: i.unlockCost, seasonMonths: i.seasonMonths }),
  ),
  ...METHODS.filter((m) => m.unlockCost > 0).map((m): Goods => ({ key: goodsKey('method', m.id), kind: 'method', id: m.id, name: m.name, level: m.level, price: m.unlockCost })),
]
const GOODS_BY_KEY = new Map(ALL_GOODS.map((g) => [g.key, g]))
const ITEM_BY_ID = new Map(SHOP_ITEMS.map((i) => [i.id, i]))
const EQUIP_BY_ID = new Map(EQUIPMENT.map((e) => [e.id, e]))

export function goodsByKey(key: string): Goods | undefined {
  return GOODS_BY_KEY.get(key)
}

export function unlockedSet(shop: ShopState): Set<string> {
  return new Set(shop.unlocked)
}

function shuffle<T>(list: readonly T[], rng: Rng): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** 抽出某一天的上架：素材 5–7 樣（沒買過、已達等級；候選不足時全列），道具各自機率出現。 */
export function rollStock(day: number, level: number, unlocked: readonly string[], rng: Rng): ShopStock {
  const owned = new Set(unlocked)
  const candidates = ALL_GOODS.filter((g) => g.level <= level && !owned.has(g.key))
  const want = SHOP_GOODS_MIN + Math.floor(rng() * (SHOP_GOODS_MAX - SHOP_GOODS_MIN + 1))
  const goods = candidates.length <= want ? candidates : shuffle(candidates, rng).slice(0, want)
  const items = SHOP_ITEMS.filter((i) => i.level <= level && rng() < SHOP_ITEM_APPEAR_P)
  return { day, goods: goods.map((g) => g.key), items: items.map((i) => i.id) }
}

export function newShop(level: number, rng: Rng): ShopState {
  return { unlocked: [], items: {}, equipment: {}, stock: rollStock(1, level, [], rng), survey: {} }
}

/** 今天商店實際陳列的素材：排除買過的，也排除超過目前等級的。 */
export function visibleGoods(shop: ShopState, level: number): Goods[] {
  const owned = new Set(shop.unlocked)
  return shop.stock.goods.flatMap((k) => {
    const g = GOODS_BY_KEY.get(k)
    return g && g.level <= level && !owned.has(k) ? [g] : []
  })
}

export function visibleItems(shop: ShopState, level: number): ShopItem[] {
  return shop.stock.items.flatMap((id) => {
    const it = ITEM_BY_ID.get(id)
    return it && it.level <= level ? [it] : []
  })
}

export function buyGoods(wallet: Wallet, shop: ShopState, level: number, key: string): ShopResult {
  const g = GOODS_BY_KEY.get(key)
  if (!g || !visibleGoods(shop, level).some((v) => v.key === key)) return fail('這樣素材今天沒有上架')
  const paid = pay(wallet, g.price)
  if (!paid) return fail('現金不足')
  return { ok: true, wallet: paid, shop: { ...shop, unlocked: [...shop.unlocked, key] }, message: `已購買「${g.name}」，之後永久可用` }
}

export function buyItem(wallet: Wallet, shop: ShopState, level: number, id: string): ShopResult {
  const it = ITEM_BY_ID.get(id)
  if (!it || !visibleItems(shop, level).some((v) => v.id === id)) return fail('這項道具今天沒有上架')
  const paid = pay(wallet, it.price)
  if (!paid) return fail('現金不足')
  return {
    ok: true,
    wallet: paid,
    shop: { ...shop, items: { ...shop.items, [id]: (shop.items[id] ?? 0) + 1 } },
    message: `已購買「${it.name}」`,
  }
}

export function equipmentTier(shop: ShopState, id: string): number {
  return shop.equipment[id] ?? 1
}

/** 下一階的資料；已是最高階為 undefined。 */
export function nextEquipmentTier(shop: ShopState, def: EquipmentDef): { tier: number; level: number; price: number } | undefined {
  const tier = equipmentTier(shop, def.id) + 1
  const t = def.tiers[tier - 1]
  return t ? { tier, level: t.level, price: t.price } : undefined
}

export function buyEquipment(wallet: Wallet, shop: ShopState, level: number, id: string): ShopResult {
  const def = EQUIP_BY_ID.get(id)
  if (!def) return fail('沒有這項設備')
  const next = nextEquipmentTier(shop, def)
  if (!next) return fail('已是最高階')
  if (level < next.level) return fail(`需要店鋪 LV${next.level}`)
  const paid = pay(wallet, next.price)
  if (!paid) return fail('現金不足')
  return {
    ok: true,
    wallet: paid,
    shop: { ...shop, equipment: { ...shop.equipment, [id]: next.tier } },
    message: `「${def.name}」升到第 ${next.tier} 階`,
  }
}

// ---------- 付費市調 ----------

/** 這個地區會出現的客群。 */
export function districtSegments(districtId: DistrictId) {
  const weights = DISTRICTS[districtId].segmentWeights
  return CUSTOMER_SEGMENTS.filter((s) => (weights[s.id] ?? 0) > 0)
}

/** 喜好數值（0–10）的文字說明；null 代表該項不計分。市調只給文字，不給數字。 */
export function prefLabel(value: number | null): string {
  if (value === null) return '沒特別要求'
  if (value <= 1) return '幾乎不碰'
  if (value <= 3) return '偏淡'
  if (value <= 5) return '適中'
  if (value <= 7) return '偏愛'
  return '超愛'
}

export function surveyDone(shop: ShopState, segmentId: string): boolean {
  return (shop.survey[segmentId]?.length ?? 0) >= TASTE_KEYS.length
}

/** 對某客群做一次市調：隨機揭露尚未知道的幾項喜好（含「沒特別要求」）。 */
export function runSurvey(wallet: Wallet, shop: ShopState, segmentId: string, rng: Rng): ShopResult {
  const seg = CUSTOMER_SEGMENTS.find((s) => s.id === segmentId)
  if (!seg) return fail('沒有這個客群')
  if (surveyDone(shop, segmentId)) return fail('這個客群的喜好已經全部掌握')
  const paid = pay(wallet, SURVEY_COST)
  if (!paid) return fail('現金不足')
  const known = shop.survey[segmentId] ?? []
  const fresh = shuffle(TASTE_KEYS.filter((k) => !known.includes(k)), rng).slice(0, SURVEY_REVEAL_COUNT)
  return {
    ok: true,
    wallet: paid,
    shop: { ...shop, survey: { ...shop.survey, [segmentId]: [...known, ...fresh] } },
    message: `「${seg.name}」市調完成，新掌握 ${fresh.length} 項喜好`,
  }
}
