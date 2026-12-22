import { describe, expect, it } from 'vitest'
import { EVENTS, EVENT_QUIET_DAYS } from '../data/events'
import { MAINTENANCE } from '../data/marketing'
import { starterStaff, newHired, type HiredStaff } from './interview'
import { applyEventMods, applyStaffEvent, eventMods, eventPreview, eventById, newEvents, openingNotice, resolveToday, rollEvent, type RollContext, type TodayEvent } from './events'
import { mergeMods, planEffects, newPlan } from './marketing'
import { operatingMods } from './upgrade'
import { newShop } from './shop'
import { EMPLOYEES } from '../data/employees'

const seq = (...v: number[]) => {
  let i = 0
  return () => v[i++ % v.length]
}
const lcg = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296
const ctx = (o: Partial<RollContext> = {}): RollContext => ({ day: 20, month: 7, weather: 'sunny', level: 3, reputation: 60, hired: 2, districtId: 'residential', ...o })
const today = (id: string, o: Partial<TodayEvent> = {}): TodayEvent => ({ id, startDay: 10, endDay: 10, rand: 0.5, ...o })
const rc = (o: object = {}) => ({ day: 10, level: 1, cleanliness: 50, maintenance: [] as string[], ...o })

describe('事件資料', () => {
  it('共 20 種、id 不重複、機率與冷卻合理', () => {
    expect(EVENTS.filter((e) => !e.condition?.districts)).toHaveLength(20)
    expect(new Set(EVENTS.map((e) => e.id)).size).toBe(EVENTS.length)
    for (const e of EVENTS) {
      expect(e.chance).toBeGreaterThan(0)
      expect(e.chance).toBeLessThan(0.2)
      expect(e.cooldown).toBeGreaterThanOrEqual(10)
      expect(e.days[0]).toBeGreaterThanOrEqual(1)
      expect(e.days[1]).toBeGreaterThanOrEqual(e.days[0])
    }
  })
  it('可擋的維護項目都存在、且有徵兆的事件才有可擋項目', () => {
    const ids = new Set(MAINTENANCE.map((m) => m.id))
    for (const e of EVENTS) {
      for (const g of e.guards ?? []) {
        expect(ids.has(g.maintenance)).toBe(true)
        expect(e.omen, e.id).toBeTruthy()
      }
    }
  })
  it('每個維護項目都不再是「尚未開放」', () => {
    expect(MAINTENANCE.every((m) => m.ready)).toBe(true)
  })
  it('有風險的壞事件（有可擋項目、或會損失現金）都有徵兆，突發事件除外', () => {
    for (const id of ['water_outage', 'power_outage', 'typhoon', 'inspection', 'fire', 'theft', 'breakdown', 'cold_snap', 'heat_wave', 'construction', 'price_hike']) {
      expect(eventById(id)?.omen, id).toBeTruthy()
    }
  })
})

describe('rollEvent', () => {
  it('前 7 天不出重大事件，之後可以', () => {
    const majors = EVENTS.filter((e) => e.major)
    expect(majors.length).toBeGreaterThan(0)
    for (let day = 1; day < EVENT_QUIET_DAYS; day++) {
      for (let s = 1; s <= 200; s++) {
        const r = rollEvent(newEvents(), ctx({ day, month: 8 }), lcg(s * 7919))
        if (r.fresh) expect(r.fresh.major).toBeFalsy()
      }
    }
    let sawMajor = false
    for (let s = 1; s <= 2000 && !sawMajor; s++) {
      const r = rollEvent(newEvents(), ctx({ day: EVENT_QUIET_DAYS, month: 8 }), lcg(s * 104729))
      sawMajor = !!r.fresh?.major
    }
    expect(sawMajor).toBe(true)
  })
  it('同一天最多一件，且機率擲不中就沒事件', () => {
    expect(rollEvent(newEvents(), ctx(), seq(0.999)).fresh).toBeUndefined()
    const r = rollEvent(newEvents(), ctx(), seq(0.1, 0.0001))
    expect(r.fresh).toBeDefined()
    expect(r.state.today?.id).toBe(r.fresh?.id)
  })
  it('冷卻中不會再出同一事件', () => {
    let st = newEvents()
    const r = rollEvent(st, ctx({ day: 30 }), seq(0.1, 0.0001))
    st = r.state
    const id = r.fresh!.id
    const def = eventById(id)!
    for (let s = 1; s <= 300; s++) {
      const n = rollEvent({ ...st, today: null }, ctx({ day: 30 + def.cooldown - 1 }), lcg(s * 31))
      expect(n.fresh?.id).not.toBe(id)
    }
  })
  it('進行中的多日事件延續、結束後清掉', () => {
    const st = { today: today('price_hike', { startDay: 10, endDay: 14 }), last: { price_hike: 10 } }
    expect(rollEvent(st, ctx({ day: 12 }), seq(0)).state.today?.id).toBe('price_hike')
    expect(rollEvent(st, ctx({ day: 12 }), seq(0)).fresh).toBeUndefined()
    const after = rollEvent(st, ctx({ day: 15 }), seq(0.999))
    expect(after.state.today).toBeNull()
  })
  it('條件：寒流只在冬天、颱風只在夏秋、颱風會把天氣改成雨', () => {
    for (let s = 1; s <= 1500; s++) {
      const r = rollEvent(newEvents(), ctx({ day: 40, month: 5 }), lcg(s * 13))
      expect(['cold_snap', 'typhoon', 'heat_wave', 'fair'].includes(r.fresh?.id ?? '') && ['cold_snap', 'typhoon'].includes(r.fresh!.id)).toBe(false)
    }
    let typhoon = false
    for (let s = 1; s <= 5000 && !typhoon; s++) {
      const r = rollEvent(newEvents(), ctx({ day: 40, month: 8 }), lcg(s * 17))
      if (r.fresh?.id === 'typhoon') {
        typhoon = true
        expect(r.weather).toBe('rainy')
      }
    }
    expect(typhoon).toBe(true)
  })
  it('沒有應徵來的員工就不會被挖角；LV1 沒有節目採訪與團訂', () => {
    for (let s = 1; s <= 3000; s++) {
      const r = rollEvent(newEvents(), ctx({ day: 40, hired: 0, level: 1, reputation: 90 }), lcg(s * 5))
      expect(['poach', 'tv_interview', 'group_order']).not.toContain(r.fresh?.id)
    }
  })
  it('整體頻率：約每 3–6 天一件新事件', () => {
    let st = newEvents()
    let n = 0
    const rng = lcg(42)
    const days = 3000
    for (let day = 10; day < days; day++) {
      const r = rollEvent(st, ctx({ day, month: ((day / 30) | 0) % 12 + 1 }), rng)
      st = r.state
      if (r.fresh) n++
    }
    const per = days / n
    expect(per).toBeGreaterThan(3)
    expect(per).toBeLessThan(8)
  })
})

describe('resolveToday：維護擋事件', () => {
  it('沒維護時照常發生，一次性損失依等級放大', () => {
    const r = resolveToday(today('theft', { rand: 0.9 }), rc({ level: 3 }))!
    expect(r.hit).toBe(true)
    expect(r.once.cash).toBe(-625)
  })
  it('保全：機率降為 20%，亂數大於 0.2 就被擋下', () => {
    const t = today('theft', { rand: 0.5 })
    expect(resolveToday(t, rc())!.hit).toBe(true)
    const g = resolveToday(t, rc({ maintenance: ['security'] }))!
    expect(g.hit).toBe(false)
    expect(g.once.cash).toBe(0)
    expect(g.chance).toBeCloseTo(0.2)
    expect(resolveToday(today('theft', { rand: 0.1 }), rc({ maintenance: ['security'] }))!.hit).toBe(true)
  })
  it('消防 / 設備保養：各擋自己的事件', () => {
    expect(resolveToday(today('fire', { rand: 0.5 }), rc({ maintenance: ['fire'] }))!.hit).toBe(false)
    expect(resolveToday(today('fire', { rand: 0.5 }), rc({ maintenance: ['repair', 'security'] }))!.hit).toBe(true)
    expect(resolveToday(today('breakdown', { rand: 0.5 }), rc({ maintenance: ['repair'] }))!.hit).toBe(false)
  })
  it('保險：現金損失減半，沒有現金損失的事件不受影響', () => {
    const a = resolveToday(today('fire', { rand: 0.9 }), rc())!
    const b = resolveToday(today('fire', { rand: 0.9 }), rc({ maintenance: ['insurance'] }))!
    expect(a.once.cash).toBe(-800)
    expect(b.once.cash).toBe(-400)
    expect(b.once.rep).toBe(-5)
    expect(resolveToday(today('influencer_visit'), rc({ maintenance: ['insurance'] }))!.once.cash).toBe(0)
  })
  it('濾水：停水傷害只剩四成', () => {
    const a = eventMods(resolveToday(today('water_outage'), rc()))
    const b = eventMods(resolveToday(today('water_outage'), rc({ maintenance: ['water'] })))
    expect(a.taste).toBe(-1)
    expect(b.taste).toBeCloseTo(-0.4)
    expect(b.traffic).toBeCloseTo(0.96)
  })
  it('衛生稽查：清潔度達標過關有好處；沒達標被罰，除蟲可降低機率', () => {
    const pass = resolveToday(today('inspection'), rc({ cleanliness: 70, level: 2 }))!
    expect(pass.passed).toBe(true)
    expect(pass.once.cash).toBe(0)
    expect(pass.once.rep).toBe(2)
    const fail = resolveToday(today('inspection', { rand: 0.9 }), rc({ cleanliness: 40 }))!
    expect(fail.once.cash).toBe(-300)
    expect(resolveToday(today('inspection', { rand: 0.9 }), rc({ cleanliness: 40, maintenance: ['pest'] }))!.hit).toBe(false)
  })
  it('食安新聞：乾淨反而加分', () => {
    expect(eventMods(resolveToday(today('food_news'), rc({ cleanliness: 80 }))).traffic).toBe(1.05)
    expect(eventMods(resolveToday(today('food_news'), rc({ cleanliness: 30 }))).traffic).toBe(0.75)
  })
  it('一次性結果只在第一天發生，多日事件之後只有持續效果', () => {
    const t = today('tv_interview', { startDay: 10, endDay: 11 })
    const d1 = resolveToday(t, rc({ day: 10, level: 2 }))!
    const d2 = resolveToday(t, rc({ day: 11, level: 2 }))!
    expect(d1.once.fame).toBeCloseTo(48)
    expect(d2.once.fame).toBe(0)
    expect(eventMods(d2).traffic).toBe(1.4)
    expect(resolveToday(t, rc({ day: 12 }))).toBeNull()
    expect(resolveToday(t, rc({ day: 9 }))).toBeNull()
  })
  it('沒有事件回傳 null', () => {
    expect(resolveToday(null, rc())).toBeNull()
  })
})

describe('套用到營業與顯示', () => {
  const base = mergeMods(operatingMods(newShop(1, () => 0.5)), planEffects(newPlan(), 'residential'))
  it('沒有事件時加成不變（氣溫修正 0、成本 ×1）', () => {
    const m = applyEventMods(base, eventMods(null))
    expect(m.trafficMult).toBe(base.trafficMult)
    expect(m.serviceSec).toBe(base.serviceSec)
    expect(m.tempShift).toBe(0)
    expect(m.costMult).toBe(1)
  })
  it('寒流降溫、停電變慢、原料漲價提高成本、團訂拉高上班族', () => {
    expect(applyEventMods(base, eventMods(resolveToday(today('cold_snap'), rc()))).tempShift).toBe(-6)
    expect(applyEventMods(base, eventMods(resolveToday(today('power_outage'), rc()))).serviceSec).toBeCloseTo(base.serviceSec * 1.4)
    expect(applyEventMods(base, eventMods(resolveToday(today('price_hike'), rc()))).costMult).toBe(1.3)
    expect(applyEventMods(base, eventMods(resolveToday(today('group_order'), rc()))).segmentBoost?.office_worker).toBe(2.5)
  })
  it('被擋下的事件沒有任何營業效果', () => {
    const r = resolveToday(today('fire', { rand: 0.5 }), rc({ maintenance: ['fire'] }))!
    const m = applyEventMods(base, eventMods(r))
    expect(m.trafficMult).toBe(base.trafficMult)
    expect(openingNotice(r, ['fire'])).toContain('沒有發生')
  })
  it('徵兆：有徵兆的事件第一天顯示、列出可擋項目與目前機率；突發事件不顯示', () => {
    const v = eventPreview(resolveToday(today('fire'), rc({ maintenance: ['fire'] })), ['fire'])!
    expect(v.status).toBe('incoming')
    expect(v.guards.map((g) => g.id)).toEqual(['fire', 'insurance'])
    expect(v.guards[0].on).toBe(true)
    expect(v.chance).toBeCloseTo(0.15)
    expect(eventPreview(resolveToday(today('rude_customer'), rc()), [])).toBeNull()
    const ongoing = eventPreview(resolveToday(today('price_hike', { startDay: 8, endDay: 12 }), rc({ day: 10 })), [])!
    expect(ongoing.status).toBe('ongoing')
    expect(ongoing.text).toContain('3 天')
  })
})

describe('員工事件', () => {
  const emp = EMPLOYEES.slice(0, 3).map((e, i) => newHired(e.id, 100, 0, i === 0 ? 'order' : null))
  const base: HiredStaff[] = [...starterStaff(), ...emp]
  it('挖角：只會走應徵來的員工，基本員工不動', () => {
    for (let s = 1; s <= 30; s++) {
      const r = applyStaffEvent(base, 'poach', lcg(s))
      expect(r.staff).toHaveLength(base.length - 1)
      expect(starterStaff().every((st) => r.staff.some((m) => m.id === st.id))).toBe(true)
    }
    expect(applyStaffEvent(starterStaff(), 'poach', seq(0.1)).text).toBe('')
  })
  it('臨時請假：一位可上班的人今天缺席，其他人不變', () => {
    const r = applyStaffEvent(base, 'leave', seq(0))
    expect(r.staff.filter((m) => m.sickDays > 0)).toHaveLength(1)
    expect(r.text).toContain('請假')
  })
})
