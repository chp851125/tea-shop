import { CLASSIC_RECIPES, type ClassicRecipe } from '../data/recipes'
import type { Recipe } from './scoring'

/** 經典配方的命中鍵：茶底｜作法｜糖度｜排序後材料（份量不計）。 */
export function recipeKey(baseTeaId: string, methodId: string | undefined, sugar: string, ingredientIds: readonly string[]): string {
  return [baseTeaId, methodId ?? 'normal', sugar, [...ingredientIds].sort().join(',')].join('|')
}

const CLASSIC_BY_KEY = new Map(
  CLASSIC_RECIPES.map((r) => [recipeKey(r.baseTeaId, r.methodId, r.sugar, r.ingredientIds), r]),
)

/** 茶底、材料、作法、糖度全部相同即命中；份量不限。未命中回傳 undefined。 */
export function matchClassic(recipe: Recipe): ClassicRecipe | undefined {
  return CLASSIC_BY_KEY.get(
    recipeKey(recipe.baseTeaId, recipe.methodId, recipe.sugar, recipe.ingredients.map((i) => i.id)),
  )
}
