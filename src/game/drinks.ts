import { INGREDIENTS } from '../data/ingredients'
import {
  JUICE_INGREDIENT_CATEGORIES,
  MAX_LISTED_BY_LEVEL,
  MILK_INGREDIENT_IDS,
  NAME_MAX,
  PRICE_MAX,
  PRICE_MIN,
  TEA_BASE_IDS,
} from '../data/pricing'
import { MAX_LEVEL, cupCost, sanitize, type MixState } from './mixing'

export type DrinkCategory = 'juice' | 'tea' | 'milk_tea' | 'blended' | 'slush' | 'other'

/** 飲料清單裡的一杯：配方快照 + 名稱、定價、上架狀態、歷史評價。 */
export interface Drink {
  id: string
  name: string
  mix: MixState
  price: number
  listed: boolean
  /** 實際營業的評分累計（0–10 分），營業功能完成後由 recordRating 寫入 */
  ratingSum: number
  ratingCount: number
}

const INGREDIENT_BY_ID = new Map(INGREDIENTS.map((i) => [i.id, i]))

/** 分類規則：作法（雪泡、冰沙）優先；茶底為奶茶或茶底加奶料為奶茶；其餘茶底為茶；水底加果蔬為果汁；剩下為其他。 */
export function drinkCategory(mix: MixState): DrinkCategory {
  if (mix.methodId === 'slush') return 'slush'
  if (mix.methodId === 'blended') return 'blended'
  const ids = mix.ingredients.map((i) => i.id)
  const isTea = TEA_BASE_IDS.includes(mix.baseTeaId)
  if (mix.baseTeaId === 'milk_tea' || (isTea && ids.some((id) => MILK_INGREDIENT_IDS.includes(id)))) return 'milk_tea'
  if (isTea) return 'tea'
  if (mix.baseTeaId === 'water' && ids.some((id) => JUICE_INGREDIENT_CATEGORIES.includes(INGREDIENT_BY_ID.get(id)?.category ?? ''))) {
    return 'juice'
  }
  return 'other'
}

/** 建議定價：成本 3 倍，進位到 5 的倍數，至少 25。 */
export function suggestedPrice(cost: number): number {
  return Math.min(PRICE_MAX, Math.max(25, Math.ceil((cost * 3) / 5) * 5))
}

export function clampPrice(price: number): number {
  if (!Number.isFinite(price)) return PRICE_MIN
  return Math.min(PRICE_MAX, Math.max(PRICE_MIN, Math.round(price)))
}

/** 名稱檢查；合法回傳 undefined。renameId 為改名時要排除的自己。 */
export function nameError(name: string, drinks: readonly Drink[], selfId?: string): string | undefined {
  const n = name.trim()
  if (n.length === 0) return '請替飲料取個名字'
  if (n.length > NAME_MAX) return `名字最多 ${NAME_MAX} 個字`
  if (drinks.some((d) => d.id !== selfId && d.name === n)) return '已經有同名的飲料'
  return undefined
}

export function createDrink(id: string, name: string, price: number, mix: MixState): Drink {
  return { id, name: name.trim(), mix, price: clampPrice(price), listed: false, ratingSum: 0, ratingCount: 0 }
}

export function drinkCost(drink: Drink, month: number): number {
  return cupCost(drink.mix, month)
}

export function profit(cost: number, price: number): number {
  return price - cost
}

/** 歷史平均評價；沒有評價回傳 undefined。 */
export function averageRating(drink: Drink): number | undefined {
  return drink.ratingCount > 0 ? drink.ratingSum / drink.ratingCount : undefined
}

export function recordRating(drink: Drink, score: number): Drink {
  return { ...drink, ratingSum: drink.ratingSum + score, ratingCount: drink.ratingCount + 1 }
}

/** 現在能不能賣：茶底、材料、作法都已解鎖，且材料在產季內。不能賣時配方保留，只是自動下架。 */
export function isSellable(drink: Drink, level: number, month: number): boolean {
  const s = sanitize(drink.mix, level, month)
  return (
    s.baseTeaId === drink.mix.baseTeaId &&
    s.methodId === drink.mix.methodId &&
    s.ingredients.length === drink.mix.ingredients.length
  )
}

/** 實際上架中（標記上架且現在能賣）。 */
export function isOnSale(drink: Drink, level: number, month: number): boolean {
  return drink.listed && isSellable(drink, level, month)
}

export function maxListed(level: number): number {
  return MAX_LISTED_BY_LEVEL[level] ?? MAX_LISTED_BY_LEVEL[MAX_LEVEL]
}

export function listedCount(drinks: readonly Drink[], level: number, month: number): number {
  return drinks.filter((d) => isOnSale(d, level, month)).length
}

export type ListBlock = 'unavailable' | 'cap'

/** 這杯能不能上架；可以回傳 undefined。已上架的不重複檢查。 */
export function listBlock(drinks: readonly Drink[], drink: Drink, level: number, month: number): ListBlock | undefined {
  if (!isSellable(drink, level, month)) return 'unavailable'
  if (!isOnSale(drink, level, month) && listedCount(drinks, level, month) >= maxListed(level)) return 'cap'
  return undefined
}

/** 設定上架／下架；不能上架時原樣回傳。 */
export function setListed(drinks: readonly Drink[], id: string, listed: boolean, level: number, month: number): Drink[] {
  const target = drinks.find((d) => d.id === id)
  if (!target) return [...drinks]
  if (listed && listBlock(drinks, target, level, month)) return [...drinks]
  return drinks.map((d) => (d.id === id ? { ...d, listed } : d))
}

export function setPrice(drinks: readonly Drink[], id: string, price: number): Drink[] {
  return drinks.map((d) => (d.id === id ? { ...d, price: clampPrice(price) } : d))
}

/** 改名；名稱不合法時原樣回傳。 */
export function renameDrink(drinks: readonly Drink[], id: string, name: string): Drink[] {
  if (nameError(name, drinks, id)) return [...drinks]
  return drinks.map((d) => (d.id === id ? { ...d, name: name.trim() } : d))
}

export function removeDrink(drinks: readonly Drink[], id: string): Drink[] {
  return drinks.filter((d) => d.id !== id)
}
