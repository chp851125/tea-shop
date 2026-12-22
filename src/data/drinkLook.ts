// 飲料外觀資料：茶底液體色、材料顏色、可疊在杯底的配料圖。純資料，美術換掉不影響規則。
import type { IngredientCategory } from './types'

/** 茶底的液體顏色。 */
export const TEA_COLOR: Readonly<Record<string, string>> = {
  water: '#dff0f5',
  black_tea: '#a8541f',
  green_tea: '#b7c84a',
  milk_tea: '#c9a074',
  coffee: '#5a3a26',
  douhua: '#f1e6cf',
  barley_tea: '#c98a3c',
  oolong: '#c8892f',
  qing_tea: '#c9c05a',
  tieguanyin: '#b8742a',
}

/** 材料分類的預設顏色（與調配頁色塊相同）。 */
export const CATEGORY_LIQUID: Readonly<Record<IngredientCategory, string>> = {
  sour_fruit: '#e8d44d',
  sweet_fruit: '#f0a050',
  melon: '#8fd18f',
  vegetable: '#6fae5a',
  bean_grain: '#a8745a',
  seasoning: '#c98b4a',
  dairy_egg: '#f1e6d0',
  topping: '#d9c9a8',
  nut: '#b89968',
  floral_herb: '#e59ab5',
  liquor: '#a03a52',
}

/** 個別材料的顏色（蓋過分類預設）。 */
export const INGREDIENT_LIQUID: Readonly<Record<string, string>> = {
  watermelon: '#f0707a',
  strawberry: '#ee5a6e',
  cranberry: '#c4324a',
  pomegranate: '#b8283f',
  dragon_fruit: '#d6407f',
  grape: '#8a5aa8',
  blueberry: '#5a5fb0',
  mulberry: '#6a2f5e',
  lemon: '#f3e25a',
  perfume_lemon: '#c9dc6a',
  green_apple: '#b4d96a',
  kiwi: '#9bc84a',
  avocado: '#a8c46a',
  matcha: '#8fb04a',
  taro: '#b49ac8',
  cocoa: '#6a4430',
  red_wine: '#8a2a45',
  brandy: '#c47a2a',
  roselle: '#b02a4a',
  rose: '#e88aa5',
  honey: '#e8b030',
  caramel: '#b8702a',
  brown_sugar: '#7a4a28',
  carrot: '#f08a2a',
  marble_soda: '#8fd6ee',
  popping_candy: '#f08ac0',
  salt_plum: '#a8543c',
  maltose: '#d99a2b',
  tomato: '#e8502f',
}

/** 可疊在杯底的配料（有對應配料圖 toppings/<id>.webp）。 */
export const TOPPING_ART: ReadonlySet<string> = new Set([
  'tapioca_pearl',
  'boba',
  'nata_de_coco',
  'grass_jelly',
  'pudding',
  'red_bean',
  'taro_ball',
  'sweet_potato_ball',
  'cheese_foam',
])
