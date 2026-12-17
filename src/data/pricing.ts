import type { DrinkCategory } from '../game/drinks'

/** 各店鋪等級的上架數量上限（數值為草案，可調整） */
export const MAX_LISTED_BY_LEVEL: Readonly<Record<number, number>> = {
  1: 4,
  2: 6,
  3: 8,
  4: 10,
  5: 12,
}

export const PRICE_MIN = 1
export const PRICE_MAX = 999
export const NAME_MAX = 12

/** 價目表的分類顯示順序與名稱 */
export const DRINK_CATEGORIES: readonly { id: DrinkCategory; label: string }[] = [
  { id: 'juice', label: '果汁' },
  { id: 'tea', label: '茶' },
  { id: 'milk_tea', label: '奶茶' },
  { id: 'blended', label: '冰沙' },
  { id: 'slush', label: '雪泡' },
  { id: 'other', label: '其他' },
]

/** 判定為「奶」的材料：搭配茶底時歸入奶茶 */
export const MILK_INGREDIENT_IDS: readonly string[] = ['fresh_milk', 'condensed_milk', 'oat_milk']

/** 判定為「茶」的茶底 */
export const TEA_BASE_IDS: readonly string[] = ['black_tea', 'green_tea', 'oolong', 'qing_tea', 'tieguanyin', 'barley_tea']

/** 水底搭配這些分類的材料，歸入果汁 */
export const JUICE_INGREDIENT_CATEGORIES: readonly string[] = ['sour_fruit', 'sweet_fruit', 'melon', 'vegetable']
