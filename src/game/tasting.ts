import type { Gender } from '../data/customers'
import type { DistrictId } from '../data/districts'
import { tasteComment } from './comments'
import { matchClassic } from './recipes'
import { drawTasters, drinkStats, hasAlcohol, scoreRecipe, type Recipe, type Rng, type TasteResult } from './scoring'
import type { ClassicRecipe } from '../data/recipes'

export interface TastingEntry {
  segmentId: string
  name: string
  gender: Gender
  result: TasteResult
  comment: string
}

export interface TastingOutcome {
  entries: TastingEntry[]
  /** 命中的經典配方（未命中為 undefined） */
  classic?: ClassicRecipe
}

/** 試喝一杯：隨機 4 位不同客群，只算口味與搭配；含酒時不抽 noAlcohol 客群。 */
export function tasteDrink(recipe: Recipe, rng: Rng, districtId?: DistrictId): TastingOutcome {
  const classic = matchClassic(recipe)
  const stats = drinkStats(recipe)
  const tasters = drawTasters(rng, hasAlcohol(recipe), undefined, districtId)
  const entries = tasters.map((t) => {
    const result = scoreRecipe(recipe, t.prefs)
    return { segmentId: t.segmentId, name: t.name, gender: t.gender, result, comment: tasteComment(stats, t, result, rng) }
  })
  return { entries, classic }
}

/** 配方冊：已發現的經典配方 id。 */
export type RecipeBook = ReadonlySet<string>

export function discoverClassic(book: RecipeBook, classic: ClassicRecipe | undefined): { book: RecipeBook; isNew: boolean } {
  if (!classic || book.has(classic.id)) return { book, isNew: false }
  return { book: new Set([...book, classic.id]), isNew: true }
}

