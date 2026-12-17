import { CREATIVE_MIN_AVG, CREATIVE_MIN_INGREDIENT_DIFF, CREATIVE_MIN_RATINGS, RARE_COMBO_MAX_CLASSICS } from '../data/business'
import { CLASSIC_RECIPES } from '../data/recipes'
import { SPECIFIC_COMBOS } from '../data/scoring'
import { averageRating, type Drink } from './drinks'
import { matchClassic } from './recipes'
import { keysOf, matches, type Recipe } from './scoring'
import { toRecipe } from './mixing'

/** 兩組材料的差集總數（A 有 B 沒有 + B 有 A 沒有）。 */
export function ingredientDiff(a: readonly string[], b: readonly string[]): number {
  const sa = new Set(a)
  const sb = new Set(b)
  let n = 0
  for (const x of sa) if (!sb.has(x)) n++
  for (const x of sb) if (!sa.has(x)) n++
  return n
}

/** 與最接近的經典配方，材料差幾樣。 */
export function minClassicDiff(ingredientIds: readonly string[]): number {
  let best = Infinity
  for (const c of CLASSIC_RECIPES) best = Math.min(best, ingredientDiff(ingredientIds, c.ingredientIds))
  return best
}

/** 絕配規則（delta > 0）的 index。 */
const GREAT_RULE_INDEXES = SPECIFIC_COMBOS.flatMap((r, i) => (r.delta > 0 ? [i] : []))

function itemsOfClassic(c: (typeof CLASSIC_RECIPES)[number]): string[][] {
  return keysOf({ baseTeaId: c.baseTeaId, ingredients: c.ingredientIds.map((id) => ({ id, portion: 'normal' as const })), sugar: c.sugar })
}

function usesRule(items: string[][], idx: number): boolean {
  return items.some((x, i) => items.some((y, j) => i < j && matches(SPECIFIC_COMBOS[idx], x, y)))
}

/** 每條絕配規則出現在幾個經典配方裡。出現越少越「少見」。 */
export const CLASSIC_COUNT_BY_RULE: ReadonlyMap<number, number> = new Map(
  GREAT_RULE_INDEXES.map((idx) => [idx, CLASSIC_RECIPES.filter((c) => usesRule(itemsOfClassic(c), idx)).length]),
)

/** 少見的絕配規則 index（SPECIFIC_COMBOS 內）：出現在不超過 RARE_COMBO_MAX_CLASSICS 個經典配方。 */
export const RARE_GREAT_RULES: readonly number[] = GREAT_RULE_INDEXES.filter(
  (i) => (CLASSIC_COUNT_BY_RULE.get(i) ?? 0) <= RARE_COMBO_MAX_CLASSICS,
)

/** 配方用到幾組少見的絕配組合。 */
export function rareGreatCombos(recipe: Recipe): number {
  const items = keysOf(recipe)
  return RARE_GREAT_RULES.filter((idx) => usesRule(items, idx)).length
}

export interface CreativeCheck {
  notClassic: boolean
  farFromClassics: boolean
  highAverage: boolean
  rareCombo: boolean
  /** 全部符合 */
  ok: boolean
}

/** 創意獎判定：不是經典、與任一經典至少差兩樣材料、平均 8 分以上（至少 10 筆評價）、用到少見絕配組合。 */
export function checkCreative(drink: Drink): CreativeCheck {
  const recipe = toRecipe(drink.mix)
  const ids = recipe.ingredients.map((i) => i.id)
  const avg = averageRating(drink)
  const notClassic = matchClassic(recipe) === undefined
  const farFromClassics = minClassicDiff(ids) >= CREATIVE_MIN_INGREDIENT_DIFF
  const highAverage = avg !== undefined && drink.ratingCount >= CREATIVE_MIN_RATINGS && avg >= CREATIVE_MIN_AVG
  const rareCombo = rareGreatCombos(recipe) > 0
  return { notClassic, farFromClassics, highAverage, rareCombo, ok: notClassic && farFromClassics && highAverage && rareCombo }
}
