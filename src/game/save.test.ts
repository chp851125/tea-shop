import { describe, expect, it } from 'vitest'
import { SAVE_KEY, SAVE_SLOTS, SAVE_VERSION } from '../data/run'
import { newGame } from './run'
import { deleteSlot, fromSave, parseSave, readSlots, toSave, writeSlot, type StorageLike } from './save'

class FakeStorage implements StorageLike {
  map = new Map<string, string>()
  getItem(k: string) {
    return this.map.get(k) ?? null
  }
  setItem(k: string, v: string) {
    this.map.set(k, v)
  }
  removeItem(k: string) {
    this.map.delete(k)
  }
}

const game = () => newGame({ shopName: '測試茶舖', startMonth: 7, term: 'year' }, () => 0.5)
const save = (now = 1000) => toSave(game(), now)

describe('parseSave', () => {
  it('新局存檔通過驗證，且經 JSON 來回後仍通過', () => {
    expect(parseSave(save())).toBeDefined()
    expect(parseSave(JSON.parse(JSON.stringify(save())))).toBeDefined()
  })
  it('fromSave 還原遊戲狀態、去掉版本與時間', () => {
    const g = fromSave(save())
    expect('version' in g).toBe(false)
    expect(g.config.shopName).toBe('測試茶舖')
  })
  it('舊存檔沒有知名度、口碑時用開局值補上；數值不合理則視為損毀', () => {
    const { fame: _f, reputation: _r, ...old } = save()
    const p = parseSave(old)
    expect(p?.fame).toBe(10)
    expect(p?.reputation).toBe(20)
    expect(parseSave({ ...save(), reputation: 101 })).toBeUndefined()
    expect(parseSave({ ...save(), fame: -1 })).toBeUndefined()
    expect(parseSave({ ...save(), fame: 250, reputation: 55 })?.fame).toBe(250)
  })
  it.each([
    ['非物件', 42],
    ['null', null],
    ['版本不符', { ...save(), version: SAVE_VERSION + 1 }],
    ['缺店名', { ...save(), config: { startMonth: 1, term: 'year' } }],
    ['月份超出範圍', { ...save(), month: 13 }],
    ['等級超出範圍', { ...save(), level: 9 }],
    ['現金不是數字', { ...save(), wallet: { cash: 'x', debtDays: 0, bankrupt: false } }],
    ['飲料引用不存在的茶底', { ...save(), drinks: [{ id: 'd1', name: 'x', price: 30, listed: true, ratingSum: 0, ratingCount: 0, mix: { baseTeaId: 'nope', ingredients: [], sugar: 'half', methodId: 'normal', temperature: 'ice' } }] }],
    ['歷史含壞資料', { ...save(), history: [{ dayIndex: 1 }] }],
    ['商店缺欄位', { ...save(), shop: { unlocked: [] } }],
  ])('壞資料：%s 回傳 undefined、不丟例外', (_n, raw) => {
    expect(parseSave(raw)).toBeUndefined()
  })
})

describe('讀寫存檔格', () => {
  it('沒有存檔時 5 格皆空，也沒有問題', () => {
    const r = readSlots(new FakeStorage())
    expect(r.slots).toHaveLength(SAVE_SLOTS)
    expect(r.slots.every((s) => s.kind === 'empty')).toBe(true)
    expect(r.problem).toBeUndefined()
  })
  it('只有寫入時才有 key；寫入後能讀回', () => {
    const st = new FakeStorage()
    expect(st.map.has(SAVE_KEY)).toBe(false)
    expect(writeSlot(st, 2, save(5)).ok).toBe(true)
    const r = readSlots(st)
    expect(r.slots[2].kind).toBe('ok')
    expect(r.slots[0].kind).toBe('empty')
  })
  it('刪除最後一個存檔時移除整個 key', () => {
    const st = new FakeStorage()
    writeSlot(st, 0, save())
    writeSlot(st, 3, save())
    deleteSlot(st, 0)
    expect(st.map.has(SAVE_KEY)).toBe(true)
    deleteSlot(st, 3)
    expect(st.map.has(SAVE_KEY)).toBe(false)
  })
  it('JSON 壞掉：不當掉、視為整份損毀；寫入可重新開始，刪除會清掉', () => {
    const st = new FakeStorage()
    st.map.set(SAVE_KEY, '{壞掉')
    const r = readSlots(st)
    expect(r.problem).toBe('broken')
    expect(r.slots.every((s) => s.kind === 'empty')).toBe(true)
    expect(writeSlot(st, 1, save()).ok).toBe(true)
    expect(readSlots(st).slots[1].kind).toBe('ok')
    st.map.set(SAVE_KEY, '[]')
    expect(deleteSlot(st, 0).ok).toBe(true)
    expect(st.map.has(SAVE_KEY)).toBe(false)
  })
  it('單一格損毀：該格顯示損毀，其他格正常，寫入別格不會動到它', () => {
    const st = new FakeStorage()
    writeSlot(st, 0, save())
    const store = JSON.parse(st.map.get(SAVE_KEY)!)
    store.slots[1] = { version: 1, hello: 'world' }
    st.map.set(SAVE_KEY, JSON.stringify(store))
    expect(readSlots(st).slots.map((s) => s.kind)).toEqual(['ok', 'broken', 'empty', 'empty', 'empty'])
    writeSlot(st, 2, save())
    expect(readSlots(st).slots.map((s) => s.kind)).toEqual(['ok', 'broken', 'ok', 'empty', 'empty'])
    deleteSlot(st, 1)
    expect(readSlots(st).slots[1].kind).toBe('empty')
  })
  it('來自較新版本的資料：回報問題，且拒絕覆寫與刪除', () => {
    const st = new FakeStorage()
    const text = JSON.stringify({ version: SAVE_VERSION + 1, slots: [null] })
    st.map.set(SAVE_KEY, text)
    expect(readSlots(st).problem).toBe('newer')
    expect(writeSlot(st, 0, save()).ok).toBe(false)
    expect(deleteSlot(st, 0).ok).toBe(false)
    expect(st.map.get(SAVE_KEY)).toBe(text)
  })
  it('儲存空間丟例外時回傳失敗而不是當掉', () => {
    const bad: StorageLike = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('quota')
      },
      removeItem: () => {
        throw new Error('denied')
      },
    }
    expect(readSlots(bad).problem).toBe('broken')
    expect(writeSlot(bad, 0, save()).ok).toBe(false)
  })
  it('存檔格編號超出範圍會被拒絕', () => {
    const st = new FakeStorage()
    expect(writeSlot(st, SAVE_SLOTS, save()).ok).toBe(false)
    expect(writeSlot(st, -1, save()).ok).toBe(false)
    expect(deleteSlot(st, 9).ok).toBe(false)
  })
})

describe('流行風潮與招牌的存檔', () => {
  it('新局有預設值，來回後保留', () => {
    const g = { ...game(), trend: { active: { category: 'tea' as const, startDay: 12, endDay: 30 }, quietUntil: 5 } }
    const p = parseSave(JSON.parse(JSON.stringify(toSave(g, 1))))
    expect(p?.trend.active?.category).toBe('tea')
    expect(p?.signature).toBeNull()
  })
  it('舊存檔沒有這兩個欄位時補預設值；壞資料視為損毀', () => {
    const { trend: _t, signature: _s, ...old } = save()
    const p = parseSave(old)
    expect(p?.trend.active).toBeNull()
    expect(p?.signature).toBeNull()
    expect(parseSave({ ...save(), signature: { drinkId: '不存在', cups: 3 } })).toBeUndefined()
    expect(parseSave({ ...save(), trend: { active: { category: 'bogus', startDay: 1, endDay: 2 }, quietUntil: 0 } })).toBeUndefined()
  })
})

describe('隨機事件的存檔', () => {
  it('新局沒有事件；來回後保留進行中的事件', () => {
    expect(parseSave(JSON.parse(JSON.stringify(save())))?.events).toEqual({ today: null, last: {} })
    const g = { ...game(), events: { today: { id: 'fire', startDay: 9, endDay: 9, rand: 0.42 }, last: { fire: 9 } } }
    const p = parseSave(JSON.parse(JSON.stringify(toSave(g, 1))))
    expect(p?.events.today?.id).toBe('fire')
    expect(p?.events.last.fire).toBe(9)
  })
  it('舊存檔沒有 events 欄位時補預設值；壞資料視為損毀', () => {
    const { events: _e, ...old } = save()
    expect(parseSave(old)?.events.today).toBeNull()
    expect(parseSave({ ...save(), events: { today: { id: '不存在', startDay: 1, endDay: 1, rand: 0.5 }, last: {} } })).toBeUndefined()
    expect(parseSave({ ...save(), events: { today: { id: 'fire', startDay: 1, endDay: 1, rand: 3 }, last: {} } })).toBeUndefined()
  })
})
