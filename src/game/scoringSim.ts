import { CUSTOMER_SEGMENTS } from '../data/customers'
import { BASE_TEAS, INGREDIENTS } from '../data/ingredients'
import { SUGAR_LEVELS } from '../data/scoring'
import { drinkStats, hasAlcohol, pairingScore, tasteResult, type Recipe } from './scoring'

export interface SegmentSimResult {
  id: string
  name: string
  total: number
  tens: number
  ratio: number
}

/** 所有「1 茶底 + 最多 2 材料 × 5 種糖度」（份量正常、喜好不浮動、一般作法）。 */
export function* allRecipes(): Generator<Recipe> {
  const ings = INGREDIENTS
  for (const base of BASE_TEAS) {
    for (const sugar of SUGAR_LEVELS) {
      yield { baseTeaId: base.id, ingredients: [], sugar }
      for (let i = 0; i < ings.length; i++) {
        yield { baseTeaId: base.id, ingredients: [{ id: ings[i].id, portion: 'normal' }], sugar }
        for (let j = i + 1; j < ings.length; j++) {
          yield {
            baseTeaId: base.id,
            ingredients: [
              { id: ings[i].id, portion: 'normal' },
              { id: ings[j].id, portion: 'normal' },
            ],
            sugar,
          }
        }
      }
    }
  }
}

/** 各客群的 10 分杯數與比例；不點含酒飲料的客群略過含酒配方。 */
export function simulate(): SegmentSimResult[] {
  const stats = CUSTOMER_SEGMENTS.map(() => ({ total: 0, tens: 0 }))
  for (const recipe of allRecipes()) {
    const ds = drinkStats(recipe)
    const pairing = pairingScore(recipe)
    const alcohol = hasAlcohol(recipe)
    CUSTOMER_SEGMENTS.forEach((seg, idx) => {
      if (alcohol && seg.noAlcohol) return
      stats[idx].total++
      if (tasteResult(ds, pairing, seg.prefs).score === 10) stats[idx].tens++
    })
  }
  return CUSTOMER_SEGMENTS.map((seg, idx) => ({
    id: seg.id,
    name: seg.name,
    total: stats[idx].total,
    tens: stats[idx].tens,
    ratio: stats[idx].tens / stats[idx].total,
  }))
}
