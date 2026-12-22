import { CUSTOMER_SEGMENTS, type CustomerSegment, type Gender, type TastePrefs } from '../data/customers'
import { BASE_TEAS, INGREDIENTS, METHODS } from '../data/ingredients'
import { START_DISTRICT, type DistrictId } from '../data/districts'
import {
  CATEGORY_RULES,
  METHOD_BONUS,
  PAIRING_BASE,
  PORTION_MULTIPLIER,
  PREF_JITTER,
  SCORE_MAX,
  SCORE_MIN,
  SPECIFIC_COMBOS,
  STAT_MAX,
  STAT_MIN,
  SUGAR_SWEET,
  TASTER_COUNT,
  TASTE_COEF,
  TEA_BASE_IDS,
  type PairRule,
  type Portion,
  type SugarLevel,
} from '../data/scoring'
import type { FlavorStats } from '../data/types'
import { matchClassic } from './recipes'

export type Rng = () => number

export interface RecipeIngredient {
  id: string
  portion: Portion
}

/** 一杯飲料的配方（冰熱、價格不影響試喝，故不放進來） */
export interface Recipe {
  baseTeaId: string
  ingredients: readonly RecipeIngredient[]
  sugar: SugarLevel
  /** 作法 id；預設 normal */
  methodId?: string
}

const STAT_KEYS = ['sweet', 'sour', 'bitter', 'rich', 'aroma'] as const

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

const BASE_BY_ID = new Map(BASE_TEAS.map((t) => [t.id, t]))
const INGREDIENT_BY_ID = new Map(INGREDIENTS.map((i) => [i.id, i]))
const METHOD_IDS = new Set(METHODS.map((m) => m.id))

/** 飲料五項數值（各限制 0–10）。 */
export function drinkStats(recipe: Recipe): FlavorStats {
  const base = BASE_BY_ID.get(recipe.baseTeaId)
  if (!base) throw new Error(`未知茶底：${recipe.baseTeaId}`)
  const sum: FlavorStats = { sweet: base.sweet, sour: base.sour, bitter: base.bitter, rich: base.rich, aroma: base.aroma }
  for (const ri of recipe.ingredients) {
    const ing = INGREDIENT_BY_ID.get(ri.id)
    if (!ing) throw new Error(`未知材料：${ri.id}`)
    const m = PORTION_MULTIPLIER[ri.portion]
    for (const k of STAT_KEYS) sum[k] += ing[k] * m
  }
  sum.sweet += SUGAR_SWEET[recipe.sugar]
  if (recipe.methodId !== undefined && !METHOD_IDS.has(recipe.methodId)) {
    throw new Error(`未知作法：${recipe.methodId}`)
  }
  const bonus = METHOD_BONUS[recipe.methodId ?? 'normal']
  if (bonus) for (const k of STAT_KEYS) sum[k] += bonus[k] ?? 0
  for (const k of STAT_KEYS) sum[k] = clamp(sum[k], STAT_MIN, STAT_MAX)
  return sum
}

/** 配方是否含酒。 */
export function hasAlcohol(recipe: Recipe): boolean {
  return recipe.ingredients.some((ri) => INGREDIENT_BY_ID.get(ri.id)?.alcohol === true)
}

// ---------- 搭配 ----------

/** 每個品項的比對鍵：自己的 id + 分類標籤（茶底中的茶類為 tea）。 */
export function keysOf(recipe: Recipe): string[][] {
  const items: string[][] = [[recipe.baseTeaId]]
  if (TEA_BASE_IDS.includes(recipe.baseTeaId)) items[0].push('tea')
  for (const ri of recipe.ingredients) {
    const ing = INGREDIENT_BY_ID.get(ri.id)
    if (!ing) throw new Error(`未知材料：${ri.id}`)
    items.push([ing.id, ing.category])
  }
  return items
}

export function matches(rule: PairRule, x: readonly string[], y: readonly string[]): boolean {
  const side = (s: readonly string[], keys: readonly string[]) => keys.some((k) => s.includes(k))
  return (side(rule.a, x) && side(rule.b, y)) || (side(rule.a, y) && side(rule.b, x))
}

/** 搭配分：基本 6，限制 0–10。 */
export function pairingScore(recipe: Recipe): number {
  const items = keysOf(recipe)
  let score = PAIRING_BASE
  const usedCategory = new Set<number>()
  const usedCombo = new Set<number>()
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      let isCombo = false
      SPECIFIC_COMBOS.forEach((rule, idx) => {
        if (matches(rule, items[i], items[j])) {
          isCombo = true
          if (!usedCombo.has(idx)) {
            usedCombo.add(idx)
            score += rule.delta
          }
        }
      })
      if (isCombo) continue // 指定組合不再套分類規則
      CATEGORY_RULES.forEach((rule, idx) => {
        if (!usedCategory.has(idx) && matches(rule, items[i], items[j])) {
          usedCategory.add(idx)
          score += rule.delta
        }
      })
    }
  }
  return clamp(score, SCORE_MIN, SCORE_MAX)
}

// ---------- 口味 ----------

/** 口味分（0–10，未四捨五入）：依飲料與喜好差距扣分，喜好為 null 的項目不計。 */
export function tasteScore(stats: FlavorStats, prefs: TastePrefs): number {
  let total = 0
  let n = 0
  for (const k of STAT_KEYS) {
    const want = prefs[k]
    if (want === null) continue
    total += Math.abs(stats[k] - want)
    n++
  }
  const mean = n === 0 ? 0 : total / n
  return clamp(10 - TASTE_COEF.slope * mean, SCORE_MIN, SCORE_MAX)
}

// ---------- 試喝 ----------

export interface Taster {
  segmentId: string
  name: string
  gender: Gender
  /** 本次抽出的喜好（已浮動、限制 0–10） */
  prefs: TastePrefs
}

export interface TasteResult {
  taste: number
  pairing: number
  /** 試喝分 =（口味 + 搭配）/ 2，四捨五入 */
  score: number
}

/** 試喝分。stats 與 pairing 可預先算好重用。 */
export function tasteResult(stats: FlavorStats, pairing: number, prefs: TastePrefs): TasteResult {
  const taste = tasteScore(stats, prefs)
  return { taste, pairing, score: Math.round((taste + pairing) / 2) }
}

export function scoreRecipe(recipe: Recipe, prefs: TastePrefs): TasteResult {
  // 經典配方：口味與搭配固定 10
  if (matchClassic(recipe)) return { taste: 10, pairing: 10, score: 10 }
  return tasteResult(drinkStats(recipe), pairingScore(recipe), prefs)
}

/** 對喜好各項套用 ±PREF_JITTER 的整數隨機浮動，限制 0–10；null 保持。 */
export function jitterPrefs(prefs: TastePrefs, rng: Rng): TastePrefs {
  const out = { ...prefs }
  for (const k of STAT_KEYS) {
    const v = prefs[k]
    if (v === null) continue
    const d = Math.floor(rng() * (2 * PREF_JITTER + 1)) - PREF_JITTER
    out[k] = clamp(v + d, STAT_MIN, STAT_MAX)
  }
  return out
}

/** 抽出一位試飲員（性別未固定的客群男女各半）。 */
export function makeTaster(segment: CustomerSegment, rng: Rng): Taster {
  const gender: Gender = segment.gender ?? (rng() < 0.5 ? 'male' : 'female')
  return { segmentId: segment.id, name: segment.name, gender, prefs: jitterPrefs(segment.prefs, rng) }
}

/** 隨機抽出 TASTER_COUNT 位不同客群的試飲員；含酒飲料不會抽到 noAlcohol 客群。 */
export function drawTasters(rng: Rng, drinkHasAlcohol: boolean, count = TASTER_COUNT, districtId: DistrictId = START_DISTRICT): Taster[] {
  const pool = CUSTOMER_SEGMENTS.filter((s) => !(drinkHasAlcohol && s.noAlcohol) && (!s.district || s.district === districtId))
  const arr = [...pool]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr.slice(0, count).map((s) => makeTaster(s, rng))
}
