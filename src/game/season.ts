import { INGREDIENTS } from '../data/ingredients'
import type { Drink } from './drinks'

// 換月份時的季節處理：非產季的飲料自動下架（配方保留），產季回來時通知可再上架，盛產月份通知成本七折。

const BY_ID = new Map(INGREDIENTS.map((i) => [i.id, i]))

/** 這杯用到的材料都在 month 這個月的產季內。 */
export function drinkInSeason(d: Drink, month: number): boolean {
  return d.mix.ingredients.every((i) => {
    const ing = BY_ID.get(i.id)
    return !ing?.seasonMonths || ing.seasonMonths.includes(month)
  })
}

export interface SeasonChange {
  /** 套用後的飲料清單（出季的已標為下架） */
  drinks: Drink[]
  /** 這次因出季而自動下架的飲料 */
  delisted: Drink[]
  /** 這次回到產季、可以再上架的飲料（先前下架或出季者） */
  back: Drink[]
  /** 這個月起盛產（成本七折）的材料名稱 */
  peak: string[]
}

/** 從 oldMonth 換到 newMonth。月份沒變時不動作。 */
export function applySeason(drinks: readonly Drink[], oldMonth: number, newMonth: number): SeasonChange {
  if (oldMonth === newMonth) return { drinks: [...drinks], delisted: [], back: [], peak: [] }
  const delisted: Drink[] = []
  const back: Drink[] = []
  const next = drinks.map((d) => {
    const was = drinkInSeason(d, oldMonth)
    const now = drinkInSeason(d, newMonth)
    if (was && !now) {
      if (!d.listed) return d
      const off = { ...d, listed: false }
      delisted.push(off)
      return off
    }
    if (!was && now) back.push(d)
    return d
  })
  const peak = INGREDIENTS.filter((i) => i.peakMonths?.includes(newMonth) && !i.peakMonths.includes(oldMonth)).map((i) => i.name)
  return { drinks: next, delisted, back, peak }
}
