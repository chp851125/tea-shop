import { describe, expect, it } from 'vitest'
import { DISTRICT_IDS, DISTRICTS } from '../data/districts'
import { CUSTOMER_SEGMENTS } from '../data/customers'
import { CLOSE_HOUR, OPEN_HOUR } from '../data/business'
import { canSwitch, clearedDistricts, openingDate, switchDistrict } from './district'
import { newGame, type GameData } from './run'
import { parseSave, toSave } from './save'
import { rivalMonth, snapshotOf } from './honors'

const rng = () => 0.5
const game = () => newGame({ shopName: '測試茶舖', startMonth: 3, term: 'year' }, rng)

function cleared(): GameData {
  const g = game()
  return {
    ...g,
    level: 5,
    month: 8,
    date: { day: 14, weekday: 5 },
    wallet: { ...g.wallet, cash: 99999 },
    book: ['x'],
    nextDrinkId: 7,
    shop: { ...g.shop, unlocked: ['ingredient:x'], items: { energy_drink: 2 }, equipment: { tank: 3 } },
    honors: { ...g.honors, unlocked: { rank_first: { dayIndex: 30, month: 3, day: 31 } }, streak: 2, bestStreak: 4, settledMonth: 5 },
  }
}

describe('地區資料', () => {
  it('每區營業時段都有人流係數，客群 id 都存在', () => {
    const ids = new Set(CUSTOMER_SEGMENTS.map((s) => s.id))
    for (const id of DISTRICT_IDS) {
      const d = DISTRICTS[id]
      expect(d.id).toBe(id)
      for (let h = OPEN_HOUR; h < CLOSE_HOUR; h++) expect(d.hourMult[h]).toBeGreaterThan(0)
      expect(Object.keys(d.segmentWeights).every((s) => ids.has(s))).toBe(true)
      expect(rivalMonth(id, 1, 1).revenue).toBeGreaterThan(0)
    }
  })
})

describe('換區', () => {
  it('沒有任何區通關時不能換；到 LV5 就算通關', () => {
    expect(canSwitch(game())).toBe(false)
    expect(() => switchDistrict(game(), 'school', false, rng)).toThrow()
    expect(clearedDistricts(cleared())).toEqual(['residential'])
  })
  it('錢、裝備、道具、素材、員工、飲料、紀錄重來；成就、配方冊、通關紀錄保留', () => {
    const g = cleared()
    const fresh = game()
    const n = switchDistrict(g, 'business', false, rng)
    expect(n.districtId).toBe('business')
    expect(n.level).toBe(1)
    expect(n.wallet).toEqual(fresh.wallet)
    expect(n.shop.unlocked).toEqual([])
    expect(n.shop.items).toEqual({})
    expect(n.shop.equipment).toEqual({})
    expect(n.staff).toEqual(fresh.staff)
    expect(n.drinks).toEqual([])
    expect(n.history).toEqual([])
    expect(n.book).toEqual(['x'])
    expect(n.cleared).toEqual(['residential'])
    expect(n.honors.unlocked).toEqual(g.honors.unlocked)
    expect(n.honors).toMatchObject({ streak: 0, bestStreak: 4, settledMonth: 0 })
    expect(n.nextDrinkId).toBe(7)
    expect(n.config).toMatchObject({ shopName: '測試茶舖', term: 'year', startMonth: 9 })
    expect(n.date.day).toBe(1)
    // 通關過就能隨時再換，回到原區也可以
    expect(switchDistrict(n, 'residential', false, rng).level).toBe(1)
  })
  it('開張日：下一個 1 日；今天還沒營業且是 1 日就用今天', () => {
    expect(openingDate({ month: 3, day: 1, weekday: 1 }, false)).toEqual({ month: 3, day: 1, weekday: 1 })
    expect(openingDate({ month: 3, day: 1, weekday: 1 }, true).month).toBe(4)
    expect(openingDate({ month: 12, day: 31, weekday: 0 }, false)).toEqual({ month: 1, day: 1, weekday: 1 })
  })
  it('累計杯數與營業額跨區接著算', () => {
    const g = cleared()
    g.honors = { ...g.honors, carried: { cups: 100, revenue: 5000 } }
    const n = switchDistrict(g, 'school', false, rng)
    const s = snapshotOf(n.honors, { ...n, bookSize: 0 })
    expect(s.totalCups).toBe(100)
    expect(s.totalRevenue).toBe(5000)
  })
  it('換區後的存檔能讀回', () => {
    const n = switchDistrict(cleared(), 'industrial', false, rng)
    const p = parseSave(JSON.parse(JSON.stringify(toSave(n, 1))))
    expect(p?.districtId).toBe('industrial')
    expect(p?.cleared).toEqual(['residential'])
  })
  it('舊存檔沒有地區欄位：住宅區，已到 LV5 的算通關', () => {
    const { districtId: _d, cleared: _c, ...old } = toSave(game(), 1)
    expect(parseSave(old)).toMatchObject({ districtId: 'residential', cleared: [] })
    expect(parseSave({ ...old, level: 5 })?.cleared).toEqual(['residential'])
    expect(parseSave({ ...toSave(game(), 1), districtId: 'moon' })).toBeUndefined()
  })
})
