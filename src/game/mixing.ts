import { BASE_TEAS, INGREDIENTS, METHODS } from '../data/ingredients'
import { MAX_INGREDIENTS_BY_LEVEL } from '../data/recipes'
import type { DistrictId } from '../data/districts'
import { PORTION_MULTIPLIER, type Portion, type SugarLevel } from '../data/scoring'
import type { BaseTea, Ingredient, IngredientCategory, Method } from '../data/types'
import type { Recipe, RecipeIngredient } from './scoring'

export type Temperature = 'ice' | 'hot'

/** 調配頁的狀態：配方 + 冰熱（冰熱不進配方，不影響試喝）。 */
export interface MixState {
  baseTeaId: string
  ingredients: RecipeIngredient[]
  sugar: SugarLevel
  methodId: string
  temperature: Temperature
}

/** 盛產月份的成本倍率（七折）。 */
export const PEAK_COST_RATE = 0.7

export const MAX_LEVEL = 5

export const DEFAULT_MIX: MixState = {
  baseTeaId: 'black_tea',
  ingredients: [],
  sugar: 'half',
  methodId: 'normal',
  temperature: 'ice',
}

const BASE_BY_ID = new Map(BASE_TEAS.map((t) => [t.id, t]))
const INGREDIENT_BY_ID = new Map(INGREDIENTS.map((i) => [i.id, i]))
const METHOD_BY_ID = new Map(METHODS.map((m) => [m.id, m]))

export function maxIngredients(level: number): number {
  return MAX_INGREDIENTS_BY_LEVEL[level] ?? MAX_INGREDIENTS_BY_LEVEL[MAX_LEVEL]
}

export type GoodsKind = 'baseTea' | 'ingredient' | 'method'

/** 商店購買（解鎖）紀錄用的鍵，例如 ingredient:lemon。 */
export function goodsKey(kind: GoodsKind, id: string): string {
  return `${kind}:${id}`
}

/**
 * 是否已解鎖：解鎖價為 0 的開局就有；其餘要在商店買過。
 * unlocked 省略代表不檢查購買（只看等級）。
 */
export function isUnlocked(kind: GoodsKind, id: string, unlockCost: number, unlocked?: ReadonlySet<string>): boolean {
  return unlockCost === 0 || unlocked === undefined || unlocked.has(goodsKey(kind, id))
}

/** 已達等級且已解鎖的茶底。 */
export function availableBaseTeas(level: number, unlocked?: ReadonlySet<string>): BaseTea[] {
  return BASE_TEAS.filter((t) => t.level <= level && isUnlocked('baseTea', t.id, t.unlockCost, unlocked))
}

/** 已達等級且已解鎖的作法。 */
export function availableMethods(level: number, unlocked?: ReadonlySet<string>): Method[] {
  return METHODS.filter((m) => m.level <= level && isUnlocked('method', m.id, m.unlockCost, unlocked))
}

/** 材料是否在產季內（沒有限定月份即全年）。 */
export function inSeason(ing: Ingredient, month: number): boolean {
  return !ing.seasonMonths || ing.seasonMonths.includes(month)
}

export type IngredientLock = 'level' | 'shop' | 'season'

/** 材料目前不能用的原因（等級 → 沒買 → 非產季）；可用回傳 undefined。 */
export function ingredientLock(
  ing: Ingredient,
  level: number,
  month: number,
  unlocked?: ReadonlySet<string>,
): IngredientLock | undefined {
  if (ing.level > level) return 'level'
  if (!isUnlocked('ingredient', ing.id, ing.unlockCost, unlocked)) return 'shop'
  if (!inSeason(ing, month)) return 'season'
  return undefined
}

/** 這樣材料在這一區是否存在（地區限定材料只在該區出現）。 */
export function inDistrict(i: Ingredient, districtId: DistrictId): boolean {
  return i.district === undefined || i.district === districtId
}

/** 依分類列出材料（含不可用者，由畫面決定如何顯示）。category 為 undefined 代表全部。 */
export function ingredientsOf(category?: IngredientCategory): Ingredient[] {
  return category ? INGREDIENTS.filter((i) => i.category === category) : [...INGREDIENTS]
}

/** 冰熱選項：冰沙、雪泡只能冰。 */
export function allowedTemperatures(methodId: string): Temperature[] {
  const m = METHOD_BY_ID.get(methodId)
  if (!m) return ['ice', 'hot']
  const list: Temperature[] = []
  if (m.allowIce) list.push('ice')
  if (m.allowHot) list.push('hot')
  return list
}

/** 把狀態修正成合法：等級或月份改變後，移除不可用的茶底、材料、作法，並裁掉超出材料數上限的部分。 */
export function sanitize(state: MixState, level: number, month: number, unlocked?: ReadonlySet<string>): MixState {
  const base = availableBaseTeas(level, unlocked).some((t) => t.id === state.baseTeaId)
    ? state.baseTeaId
    : DEFAULT_MIX.baseTeaId
  const methodId = availableMethods(level, unlocked).some((m) => m.id === state.methodId) ? state.methodId : 'normal'
  const ingredients = state.ingredients
    .filter((ri) => {
      const ing = INGREDIENT_BY_ID.get(ri.id)
      return ing !== undefined && ingredientLock(ing, level, month, unlocked) === undefined
    })
    .slice(0, maxIngredients(level))
  const temps = allowedTemperatures(methodId)
  const temperature = temps.includes(state.temperature) ? state.temperature : temps[0]
  return { ...state, baseTeaId: base, methodId, ingredients, temperature }
}

/** 加入或移除材料。加入時若已達上限則不變。 */
export function toggleIngredient(state: MixState, id: string, level: number): MixState {
  if (state.ingredients.some((ri) => ri.id === id)) {
    return { ...state, ingredients: state.ingredients.filter((ri) => ri.id !== id) }
  }
  if (state.ingredients.length >= maxIngredients(level)) return state
  return { ...state, ingredients: [...state.ingredients, { id, portion: 'normal' }] }
}

export function setPortion(state: MixState, id: string, portion: Portion): MixState {
  return { ...state, ingredients: state.ingredients.map((ri) => (ri.id === id ? { ...ri, portion } : ri)) }
}

/** 換作法；冰沙、雪泡自動切成冰。 */
export function setMethod(state: MixState, methodId: string): MixState {
  const temps = allowedTemperatures(methodId)
  return { ...state, methodId, temperature: temps.includes(state.temperature) ? state.temperature : temps[0] }
}

/** 轉成計分用的配方。 */
export function toRecipe(state: MixState): Recipe {
  return {
    baseTeaId: state.baseTeaId,
    ingredients: state.ingredients,
    sugar: state.sugar,
    methodId: state.methodId,
  }
}

/** 單項材料的每杯成本：隨份量縮放，盛產月份打七折。 */
export function ingredientCost(ing: Ingredient, portion: Portion, month: number): number {
  const peak = ing.peakMonths?.includes(month) ? PEAK_COST_RATE : 1
  return ing.cost * PORTION_MULTIPLIER[portion] * peak
}

/** 每杯成本 = 茶底 + 各材料（隨份量、盛產折扣）。 */
export function cupCost(state: MixState, month: number): number {
  const base = BASE_BY_ID.get(state.baseTeaId)
  if (!base) throw new Error(`未知茶底：${state.baseTeaId}`)
  let sum = base.cost
  for (const ri of state.ingredients) {
    const ing = INGREDIENT_BY_ID.get(ri.id)
    if (!ing) throw new Error(`未知材料：${ri.id}`)
    sum += ingredientCost(ing, ri.portion, month)
  }
  return sum
}
