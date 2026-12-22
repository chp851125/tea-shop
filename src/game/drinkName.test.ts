import { describe, expect, it } from 'vitest'
import { NAME_MAX } from '../data/pricing'
import { suggestName } from './drinkName'
import { createDrink, nameError } from './drinks'
import { DEFAULT_MIX, toggleIngredient } from './mixing'

describe('預設飲料名稱', () => {
  const mix = toggleIngredient(DEFAULT_MIX, 'lemon', 5)

  it('由材料與茶底組成，可直接儲存', () => {
    const name = suggestName(mix, [])
    expect(name).toContain('檸檬')
    expect(nameError(name, [])).toBeUndefined()
  })

  it('重名時加編號', () => {
    const first = suggestName(mix, [])
    const second = suggestName(mix, [createDrink('d1', first, 30, mix)])
    expect(second).not.toBe(first)
    expect(second.endsWith('2')).toBe(true)
  })

  it('材料多也不超過字數上限', () => {
    const many = ['lemon', 'orange', 'watermelon', 'boba', 'fresh_milk'].reduce((m, id) => toggleIngredient(m, id, 5), DEFAULT_MIX)
    expect(suggestName(many, []).length).toBeLessThanOrEqual(NAME_MAX)
  })
})
