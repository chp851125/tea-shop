import type { DistrictId } from './districts'

/** 五項口味數值，皆為 0–5 整數。 */
export interface FlavorStats {
  sweet: number // 甜
  sour: number // 酸
  bitter: number // 苦
  rich: number // 濃
  aroma: number // 香
}

export type IngredientCategory =
  | 'sour_fruit' // 酸果
  | 'sweet_fruit' // 甜果
  | 'melon' // 瓜果
  | 'vegetable' // 蔬菜
  | 'bean_grain' // 豆穀
  | 'seasoning' // 調味
  | 'dairy_egg' // 乳蛋
  | 'topping' // 配料
  | 'nut' // 堅果
  | 'floral_herb' // 花草
  | 'liquor' // 酒香

export interface Ingredient extends FlavorStats {
  id: string
  name: string
  /** 解鎖所需店鋪等級（1–5） */
  level: number
  category: IngredientCategory
  /** 每杯成本 */
  cost: number
  /** 解鎖價；0 代表開局就有 */
  unlockCost: number
  /** 含酒；未成年客人與試飲員不點 */
  alcohol: boolean
  /** 地區限定：只有在這一區能買、能用 */
  district?: DistrictId
  /** 限定月份（1–12）；有值時非這些月份不能使用 */
  seasonMonths?: readonly number[]
  /** 盛產月份（1–12）；成本打七折 */
  peakMonths?: readonly number[]
}

export interface BaseTea extends FlavorStats {
  id: string
  name: string
  level: number
  cost: number
  unlockCost: number
}

export interface Method {
  id: string
  name: string
  level: number
  unlockCost: number
  allowIce: boolean
  allowHot: boolean
}
