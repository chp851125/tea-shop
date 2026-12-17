import { describe, expect, it } from 'vitest'
import { DEFAULT_MIX, type MixState } from './mixing'
import {
  averageRating,
  clampPrice,
  createDrink,
  drinkCategory,
  isOnSale,
  listBlock,
  listedCount,
  maxListed,
  nameError,
  recordRating,
  removeDrink,
  renameDrink,
  setListed,
  setPrice,
  suggestedPrice,
  type Drink,
} from './drinks'

const mix = (over: Partial<MixState>): MixState => ({ ...DEFAULT_MIX, ...over })
const ings = (...ids: string[]) => ids.map((id) => ({ id, portion: 'normal' as const }))
const mk = (id: string, over: Partial<MixState> = {}, name = id): Drink => createDrink(id, name, 40, mix(over))

describe('分類', () => {
  it('水底加果蔬為果汁', () => {
    expect(drinkCategory(mix({ baseTeaId: 'water', ingredients: ings('lemon') }))).toBe('juice')
  })
  it('茶底為茶', () => {
    expect(drinkCategory(mix({ baseTeaId: 'green_tea', ingredients: ings('orange') }))).toBe('tea')
  })
  it('奶茶底或茶底加奶料為奶茶', () => {
    expect(drinkCategory(mix({ baseTeaId: 'milk_tea' }))).toBe('milk_tea')
    expect(drinkCategory(mix({ baseTeaId: 'black_tea', ingredients: ings('fresh_milk') }))).toBe('milk_tea')
  })
  it('冰沙、雪泡以作法為準', () => {
    expect(drinkCategory(mix({ baseTeaId: 'water', ingredients: ings('mango'), methodId: 'blended' }))).toBe('blended')
    expect(drinkCategory(mix({ baseTeaId: 'milk_tea', methodId: 'slush' }))).toBe('slush')
  })
  it('其他：咖啡、豆花、水底沒有果蔬', () => {
    expect(drinkCategory(mix({ baseTeaId: 'coffee' }))).toBe('other')
    expect(drinkCategory(mix({ baseTeaId: 'water', ingredients: ings('red_bean') }))).toBe('other')
  })
})

describe('定價與命名', () => {
  it('建議定價進位到 5 且至少 25', () => {
    expect(suggestedPrice(3)).toBe(25)
    expect(suggestedPrice(10)).toBe(30)
    expect(suggestedPrice(11)).toBe(35)
  })
  it('定價限制在範圍內並取整', () => {
    expect(clampPrice(0)).toBe(1)
    expect(clampPrice(5000)).toBe(999)
    expect(clampPrice(30.6)).toBe(31)
    expect(clampPrice(NaN)).toBe(1)
  })
  it('名稱不可空白、過長或重複', () => {
    const list = [mk('a', {}, '甲')]
    expect(nameError('  ', list)).toBeDefined()
    expect(nameError('一二三四五六七八九十一二三', list)).toBeDefined()
    expect(nameError('甲', list)).toBeDefined()
    expect(nameError('甲', list, 'a')).toBeUndefined()
    expect(nameError('乙', list)).toBeUndefined()
  })
  it('改名、改價', () => {
    const list = [mk('a', {}, '甲'), mk('b', {}, '乙')]
    expect(renameDrink(list, 'a', '乙')[0].name).toBe('甲')
    expect(renameDrink(list, 'a', ' 丙 ')[0].name).toBe('丙')
    expect(setPrice(list, 'a', 55)[0].price).toBe(55)
  })
})

describe('上架', () => {
  it('上架數量受店鋪等級限制', () => {
    const n = maxListed(1)
    let list = Array.from({ length: n + 1 }, (_, i) => mk(`d${i}`))
    for (const d of list) list = setListed(list, d.id, true, 1, 5)
    expect(listedCount(list, 1, 5)).toBe(n)
    expect(listBlock(list, list[n], 1, 5)).toBe('cap')
    // 升級後可再上架
    list = setListed(list, list[n].id, true, 2, 5)
    expect(listedCount(list, 2, 5)).toBe(n + 1)
  })
  it('下架後空出名額，且保留配方', () => {
    let list = Array.from({ length: maxListed(1) }, (_, i) => mk(`d${i}`))
    for (const d of list) list = setListed(list, d.id, true, 1, 5)
    list = setListed(list, 'd0', false, 1, 5)
    expect(list[0].mix).toEqual(mix({}))
    expect(listedCount(list, 1, 5)).toBe(maxListed(1) - 1)
  })
  it('非產季的飲料不能上架，已上架的自動不計', () => {
    const summer = mk('s', { baseTeaId: 'water', ingredients: ings('lemon', 'watermelon') })
    const seasonal = mk('x', { baseTeaId: 'water', ingredients: ings('strawberry') })
    expect(listBlock([seasonal], seasonal, 2, 1)).toBeUndefined()
    expect(listBlock([seasonal], seasonal, 2, 7)).toBe('unavailable')
    const onList = setListed([seasonal], 'x', true, 2, 1)
    expect(isOnSale(onList[0], 2, 1)).toBe(true)
    expect(isOnSale(onList[0], 2, 7)).toBe(false) // 非產季自動下架
    expect(onList[0].listed).toBe(true) // 配方與上架標記保留，產季回來自動恢復
    // 用等級不足代替產季：LV1 不能上架需要 LV2 茶底的飲料
    const locked = mk('l', { baseTeaId: 'milk_tea' })
    expect(listBlock([locked], locked, 1, 5)).toBe('unavailable')
    expect(setListed([locked], 'l', true, 1, 5)[0].listed).toBe(false)
    const on = setListed([summer], 's', true, 1, 5)
    expect(isOnSale(on[0], 1, 5)).toBe(true)
  })
  it('降級後不能賣的飲料不算上架', () => {
    let list = [mk('m', { baseTeaId: 'milk_tea' })]
    list = setListed(list, 'm', true, 2, 5)
    expect(isOnSale(list[0], 2, 5)).toBe(true)
    expect(isOnSale(list[0], 1, 5)).toBe(false)
    expect(list[0].listed).toBe(true)
  })
  it('刪除', () => {
    expect(removeDrink([mk('a'), mk('b')], 'a').map((d) => d.id)).toEqual(['b'])
  })
})

describe('歷史評價', () => {
  it('沒有評價為 undefined，累計後取平均', () => {
    let d = mk('a')
    expect(averageRating(d)).toBeUndefined()
    d = recordRating(recordRating(d, 6), 9)
    expect(averageRating(d)).toBe(7.5)
  })
})
