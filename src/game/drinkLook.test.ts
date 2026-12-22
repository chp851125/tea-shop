import { describe, expect, it } from 'vitest'
import { artUrl, equipmentArtPath } from '../art/paths'
import { INGREDIENTS } from '../data/ingredients'
import { TOPPING_ART } from '../data/drinkLook'
import { drinkLook } from './drinkLook'
import type { MixState } from './mixing'

const mix = (over: Partial<MixState> = {}): MixState => ({ baseTeaId: 'black_tea', ingredients: [], sugar: 'half', methodId: 'normal', temperature: 'ice', ...over })

describe('drinkLook', () => {
  it('杯型依作法與冷熱決定', () => {
    expect(drinkLook(mix()).cup).toBe('tall')
    expect(drinkLook(mix({ temperature: 'hot' })).cup).toBe('hot')
    expect(drinkLook(mix({ methodId: 'blended' })).cup).toBe('blended')
    expect(drinkLook(mix({ methodId: 'slush' })).cup).toBe('slush')
  })
  it('只有茶底時液體色就是茶色', () => {
    expect(drinkLook(mix({ baseTeaId: 'black_tea' })).liquid).toBe('#a8541f')
  })
  it('材料會改變液體色，配料類不調色而是疊在杯底', () => {
    const base = drinkLook(mix()).liquid
    const withLemon = drinkLook(mix({ ingredients: [{ id: 'lemon', portion: 'normal' }] }))
    expect(withLemon.liquid).not.toBe(base)
    const withBoba = drinkLook(mix({ ingredients: [{ id: 'boba', portion: 'normal' }] }))
    expect(withBoba.liquid).toBe(base)
    expect(withBoba.toppings).toEqual(['boba'])
  })
  it('配料最多疊 3 層，奶蓋另外標記', () => {
    const ids = ['boba', 'pudding', 'red_bean', 'taro_ball', 'cheese_foam']
    const look = drinkLook(mix({ ingredients: ids.map((id) => ({ id, portion: 'normal' })) }))
    expect(look.toppings).toHaveLength(3)
    expect(look.foam).toBe(true)
  })
  it('配料圖清單都是存在的材料', () => {
    for (const id of TOPPING_ART) expect(INGREDIENTS.some((i) => i.id === id)).toBe(true)
  })
})

describe('artUrl', () => {
  it('相容 Pages 的 base', () => {
    expect(artUrl('ingredients/lemon', '/tea-shop/')).toBe('/tea-shop/art/ingredients/lemon.webp')
    expect(artUrl('ingredients/lemon', '/tea-shop')).toBe('/tea-shop/art/ingredients/lemon.webp')
    expect(artUrl('ui/coin', '/')).toBe('/art/ui/coin.webp')
  })
  it('設備與制服的圖路徑', () => {
    expect(equipmentArtPath('mixer', 2)).toBe('equipment/mixer-2')
    expect(equipmentArtPath('uniform', 4)).toBe('uniforms/4')
  })
})
