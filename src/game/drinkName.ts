// 調配頁的預設飲料名稱：由配方組出來，玩家可以改。
import { NAME_MAX } from '../data/pricing'
import { BASE_TEAS, INGREDIENTS, METHODS } from '../data/ingredients'
import { nameError, type Drink } from './drinks'
import type { MixState } from './mixing'

const INGREDIENT_NAME = new Map(INGREDIENTS.map((i) => [i.id, i.name]))

/** 例：檸檬綠茶、芒果珍珠奶茶冰沙；太長就只留第一樣材料，重名加編號。 */
export function suggestName(mix: MixState, drinks: readonly Drink[]): string {
  const tea = BASE_TEAS.find((t) => t.id === mix.baseTeaId)?.name ?? ''
  const method = mix.methodId === 'normal' ? '' : (METHODS.find((m) => m.id === mix.methodId)?.name ?? '')
  const parts = mix.ingredients.map((i) => INGREDIENT_NAME.get(i.id) ?? '')
  const hot = mix.temperature === 'hot' ? '熱' : ''
  let base = hot + parts.join('') + tea + method
  if (base.length > NAME_MAX) base = (hot + (parts[0] ?? '') + tea + method).slice(0, NAME_MAX)
  let name = base
  for (let n = 2; nameError(name, drinks) && n <= drinks.length + 2; n++) name = base.slice(0, NAME_MAX - String(n).length) + n
  return name
}
