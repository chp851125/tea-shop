import {
  BUY_FLOOR,
  BUY_RANGE,
  CHOICE_SHARPNESS,
  COMMENT_BORED_PENALTY,
  COMMENT_LOW_SCORE,
  PRICE_FULL_SCORE,
  SATIETY_FREE,
  SATIETY_MAX,
  SATIETY_STEP,
  SCORE_WEIGHTS,
} from '../data/business'
import { PRICE_SENSITIVITY } from '../data/customerTraits'
import { DISTRICTS, type DistrictId } from '../data/districts'
import { BUDGET_SCORE_POINTS, STUDENT_BUDGET, WINTER_BUDGET_MULT } from '../data/school'
import { periodOf } from './school'
import type { TastePrefs } from '../data/customers'
import { ORDER_COMMENTS, type OrderCommentKind } from '../data/orderComments'
import type { FlavorStats } from '../data/types'
import { tasteComment } from './comments'
import { drinkCategory, drinkCost, isOnSale, suggestedPrice, type Drink, type DrinkCategory } from './drinks'
import { toRecipe, type Temperature } from './mixing'
import { matchClassic } from './recipes'
import { drinkStats, hasAlcohol, pairingScore, tasteResult, type Rng, type Taster } from './scoring'
import { interpolate, priceScore, temperatureScore } from './weather'

/** 上架飲料的預先計算結果（一天內不變），避免每位客人重算。 */
export interface MenuEntry {
  drink: Drink
  category: DrinkCategory
  stats: FlavorStats
  pairing: number
  classic: boolean
  alcohol: boolean
  temperature: Temperature
  cost: number
  /** 價格分的參考價（建議定價） */
  reference: number
}

/** 目前實際上架（已上架、已解鎖、在產季）的飲料。 */
export function buildMenu(drinks: readonly Drink[], level: number, month: number): MenuEntry[] {
  return drinks
    .filter((d) => isOnSale(d, level, month))
    .map((drink) => {
      const recipe = toRecipe(drink.mix)
      const cost = drinkCost(drink, month)
      return {
        drink,
        category: drinkCategory(drink.mix),
        stats: drinkStats(recipe),
        pairing: pairingScore(recipe),
        classic: matchClassic(recipe) !== undefined,
        alcohol: hasAlcohol(recipe),
        temperature: drink.mix.temperature,
        cost,
        reference: suggestedPrice(cost),
      }
    })
}

/** 單筆評分：四項 0–10（未四捨五入）、喝膩懲罰、總評。 */
export interface Appraisal {
  taste: number
  pairing: number
  temp: number
  price: number
  /** 喝膩從口味扣掉的分數 */
  boredPenalty: number
  overall: number
}

/** boredLevel：這位客人對這杯的膩感累積（非熟客為 0）。 */
export function appraise(
  entry: MenuEntry,
  segmentId: string,
  prefs: TastePrefs,
  feel: number,
  boredLevel: number,
  price = entry.drink.price,
  /** 設備造成的口味分調整（口感加成、穩定度浮動）；經典配方不套用 */
  tasteAdjust = 0,
  /** 地區的價格敏感度倍率與這位客人的零用錢上限 */
  money: { sensitivity?: number; budget?: number } = {},
): Appraisal {
  const base = entry.classic ? { taste: 10, pairing: 10 } : tasteResult(entry.stats, entry.pairing, prefs)
  const boredPenalty = Math.min(SATIETY_MAX, Math.max(0, boredLevel - SATIETY_FREE) * SATIETY_STEP)
  const taste = Math.max(0, Math.min(10, base.taste + (entry.classic ? 0 : tasteAdjust)) - boredPenalty)
  const temp = temperatureScore(entry.temperature, feel)
  const fair = priceScore(price, entry.reference, (PRICE_SENSITIVITY[segmentId] ?? 1) * (money.sensitivity ?? 1))
  const priceS = money.budget === undefined ? fair : Math.min(fair, budgetScore(price, money.budget))
  const w = SCORE_WEIGHTS
  const overall = taste * w.taste + base.pairing * w.pairing + temp * w.temp + priceS * w.price
  return { taste, pairing: base.pairing, temp, price: priceS, boredPenalty, overall }
}

/** 零用錢分：價格在上限內不扣，超過後快速下降。 */
export function budgetScore(price: number, budget: number): number {
  return interpolate(BUDGET_SCORE_POINTS, price / budget)
}

/** 這個客群在這一區的零用錢上限（沒有上限為 undefined）。day 有給時，寒假有壓歲錢。 */
export function budgetOf(districtId: DistrictId, segmentId: string, month?: number, day?: number): number | undefined {
  if (!DISTRICTS[districtId].schoolCalendar) return undefined
  const base = STUDENT_BUDGET[segmentId]
  if (base === undefined) return undefined
  const winter = month !== undefined && day !== undefined && periodOf(month, day)?.id === 'winter'
  return winter ? base * WINTER_BUDGET_MULT : base
}

/** 購買機率：總評越高越想買；價格分太低再打折。 */
export function buyProbability(a: Appraisal): number {
  const appeal = Math.min(1, Math.max(0, (a.overall - BUY_FLOOR) / BUY_RANGE))
  return appeal * Math.min(1, a.price / PRICE_FULL_SCORE)
}

/** 依總評加權隨機挑一杯（boosts 為各杯的額外權重倍率，如流行風潮）；沒有可選時回傳 undefined。 */
export function chooseIndex(overalls: readonly number[], rng: Rng, boosts?: readonly number[]): number | undefined {
  if (overalls.length === 0) return undefined
  const weights = overalls.map((o, i) => Math.exp(CHOICE_SHARPNESS * o) * (boosts?.[i] ?? 1))
  let r = rng() * weights.reduce((s, w) => s + w, 0)
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i]
    if (r < 0) return i
  }
  return weights.length - 1
}

function pick(kind: OrderCommentKind, rng: Rng): string {
  const pool = ORDER_COMMENTS[kind]
  return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))]
}

/**
 * 評語：漏杯 > 喝膩 > 價格或溫度（取較低者，需 ≤ 門檻）> 口味與搭配（沿用試喝評語）。
 */
export function orderComment(entry: MenuEntry, a: Appraisal, taster: Taster, rng: Rng, leaked = false): string {
  if (leaked) return pick('leak', rng)
  if (a.boredPenalty >= COMMENT_BORED_PENALTY) return pick('bored', rng)
  const priceLow = a.price <= COMMENT_LOW_SCORE
  const tempLow = a.temp <= COMMENT_LOW_SCORE
  if (priceLow || tempLow) {
    if (priceLow && (!tempLow || a.price <= a.temp)) return pick('priceHigh', rng)
    return pick(entry.temperature === 'ice' ? 'tempTooCold' : 'tempTooHot', rng)
  }
  const score = Math.round((a.taste + a.pairing) / 2)
  return tasteComment(entry.stats, taster, { taste: a.taste, pairing: a.pairing, score }, rng)
}
