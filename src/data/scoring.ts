import type { FlavorStats } from './types'

export type SugarLevel = 'none' | 'micro' | 'half' | 'less' | 'full'
export type Portion = 'less' | 'normal' | 'more'

/** 糖度加甜 */
export const SUGAR_SWEET: Record<SugarLevel, number> = {
  none: 0,
  micro: 1,
  half: 2,
  less: 3,
  full: 4,
}

export const SUGAR_LEVELS: readonly SugarLevel[] = ['none', 'micro', 'half', 'less', 'full']

/** 材料份量倍率 */
export const PORTION_MULTIPLIER: Record<Portion, number> = {
  less: 0.6,
  normal: 1,
  more: 1.4,
}

/** 作法對飲料數值的加成（冰沙、雪泡：濃 +1） */
export const METHOD_BONUS: Record<string, Partial<FlavorStats>> = {
  blended: { rich: 1 },
  slush: { rich: 1 },
}

export const STAT_MIN = 0
export const STAT_MAX = 10

/** 屬於「茶」類的茶底（紅、綠、青、烏龍、鐵觀音、麥茶） */
export const TEA_BASE_IDS: readonly string[] = [
  'black_tea',
  'green_tea',
  'qing_tea',
  'oolong',
  'tieguanyin',
  'barley_tea',
]

/** 每次抽出時，客群喜好各項隨機浮動的最大幅度（整數 ±N） */
export const PREF_JITTER = 1

/** 試喝員每次抽出人數 */
export const TASTER_COUNT = 4

/** 口味分係數（可調整） */
export const TASTE_COEF = {
  /** 口味 = 10 − slope × 平均每項差距（只計喜好非「-」的項目） */
  slope: 0.5,
}

export const PAIRING_BASE = 6
export const SCORE_MIN = 0
export const SCORE_MAX = 10

/**
 * 搭配規則的比對鍵：每個品項（茶底或材料）擁有「自己的 id」與「分類／茶類標籤」。
 * 規則兩側各是「任一鍵符合即可」的清單。
 * 標籤：sour_fruit sweet_fruit melon vegetable bean_grain seasoning dairy_egg topping nut
 *       floral_herb liquor tea（茶類茶底）。奶茶茶底的 id 即 milk_tea。
 */
export interface PairRule {
  a: readonly string[]
  b: readonly string[]
  delta: number
}

/** 分類規則：每條最多算一次。指定組合命中的配對，不再套用分類規則。 */
export const CATEGORY_RULES: readonly PairRule[] = [
  { a: ['sour_fruit'], b: ['sweet_fruit'], delta: 1 },
  { a: ['sour_fruit'], b: ['dairy_egg'], delta: -3 },
  { a: ['floral_herb'], b: ['tea'], delta: 1 },
  { a: ['bean_grain'], b: ['dairy_egg'], delta: 2 },
  { a: ['nut'], b: ['dairy_egg'], delta: 2 },
  { a: ['topping'], b: ['dairy_egg', 'milk_tea'], delta: 1 },
  { a: ['vegetable'], b: ['bean_grain'], delta: -2 },
  { a: ['liquor'], b: ['sour_fruit'], delta: 1 },
  { a: ['liquor'], b: ['dairy_egg'], delta: -2 },
]

const GREAT = 3
const BAD = -4

const combo = (a: string, b: string, delta: number): PairRule => ({ a: [a], b: [b], delta })

/** 指定組合：絕配 +3、地雷 −4 */
export const SPECIFIC_COMBOS: readonly PairRule[] = [
  // 絕配（檸檬/蜂蜜、金桔/檸檬、百香果/綠茶、梅子/綠茶、草莓/煉乳、芒果/優格、檸檬/酵母乳、
  // 黑糖/鮮奶、黑糖/波霸、芋頭/鮮奶、紅豆/抹茶、西瓜/海鹽、桂花/烏龍、玫瑰/荔枝、焦糖/布丁、桂圓/生薑）
  combo('lemon', 'honey', GREAT),
  combo('kumquat', 'lemon', GREAT),
  combo('passion_fruit', 'green_tea', GREAT),
  combo('plum', 'green_tea', GREAT),
  combo('strawberry', 'condensed_milk', GREAT),
  combo('mango', 'yogurt', GREAT),
  combo('lemon', 'yeast_drink', GREAT),
  combo('brown_sugar', 'fresh_milk', GREAT),
  combo('brown_sugar', 'boba', GREAT),
  combo('taro', 'fresh_milk', GREAT),
  combo('red_bean', 'matcha', GREAT),
  combo('watermelon', 'sea_salt', GREAT),
  combo('osmanthus', 'oolong', GREAT),
  combo('rose', 'lychee', GREAT),
  combo('caramel', 'pudding', GREAT),
  combo('longan', 'ginger', GREAT),
  // 文教區限定材料
  combo('marble_soda', 'lemon', GREAT),
  combo('popping_candy', 'watermelon', GREAT),
  combo('marble_soda', 'fresh_milk', BAD),
  combo('popping_candy', 'coffee', BAD),
  // 工業區限定材料
  combo('salt_plum', 'sugarcane', GREAT),
  combo('maltose', 'peanut', GREAT),
  combo('salt_plum', 'fresh_milk', BAD),
  combo('maltose', 'watermelon', BAD),
  // 地雷
  combo('lemon', 'fresh_milk', BAD),
  combo('passion_fruit', 'fresh_milk', BAD),
  combo('tomato', 'fresh_milk', BAD),
  combo('durian', 'red_wine', BAD),
  combo('asparagus', 'strawberry', BAD),
  { a: ['garlic'], b: ['sweet_fruit', 'melon'], delta: BAD },
]
