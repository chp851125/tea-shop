// 飲料外觀：杯子、液體顏色、杯底配料。純函式，與 React 無關。
import { CATEGORY_LIQUID, INGREDIENT_LIQUID, TEA_COLOR, TOPPING_ART } from '../data/drinkLook'
import { INGREDIENTS } from '../data/ingredients'
import type { MixState } from './mixing'

export type CupKind = 'tall' | 'blended' | 'slush' | 'hot'

export interface DrinkLook {
  cup: CupKind
  /** 液體顏色（#rrggbb） */
  liquid: string
  /** 液面高度（0–1，占杯高） */
  fill: number
  /** 杯底配料圖 id，由下往上疊；最多 3 層 */
  toppings: string[]
  /** 奶蓋飄在最上層（cheese_foam 另外處理，不算在 toppings） */
  foam: boolean
}

const INGREDIENT_BY_ID = new Map(INGREDIENTS.map((i) => [i.id, i]))
export const MAX_TOPPING_LAYERS = 3
/** 液體顏色裡茶底的權重；其餘平分給有顏色的材料。 */
const TEA_WEIGHT = 2

const toRgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]
const toHex = (c: number[]) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')

/** 材料在液體裡的顏色；配料類（珍珠等）不調色，改由杯底圖呈現。 */
function liquidColorOf(id: string): string | undefined {
  if (TOPPING_ART.has(id)) return undefined
  const ing = INGREDIENT_BY_ID.get(id)
  if (!ing) return undefined
  return INGREDIENT_LIQUID[id] ?? CATEGORY_LIQUID[ing.category]
}

export function drinkLook(mix: MixState): DrinkLook {
  const cup: CupKind = mix.temperature === 'hot' ? 'hot' : mix.methodId === 'blended' ? 'blended' : mix.methodId === 'slush' ? 'slush' : 'tall'
  const parts: { rgb: [number, number, number]; w: number }[] = [{ rgb: toRgb(TEA_COLOR[mix.baseTeaId] ?? '#c58a3c'), w: TEA_WEIGHT }]
  const toppings: string[] = []
  let foam = false
  for (const ri of mix.ingredients) {
    if (ri.id === 'cheese_foam') foam = true
    else if (TOPPING_ART.has(ri.id) && toppings.length < MAX_TOPPING_LAYERS) toppings.push(ri.id)
    const c = liquidColorOf(ri.id)
    if (c) parts.push({ rgb: toRgb(c), w: 1 })
  }
  const total = parts.reduce((s, p) => s + p.w, 0)
  const liquid = toHex([0, 1, 2].map((k) => parts.reduce((s, p) => s + p.rgb[k] * p.w, 0) / total))
  // 冰沙、雪泡裝得滿一點
  const fill = cup === 'blended' || cup === 'slush' ? 0.82 : 0.78
  return { cup, liquid, fill, toppings, foam }
}
