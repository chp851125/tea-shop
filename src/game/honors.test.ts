import { describe, expect, it } from 'vitest'
import { ACHIEVEMENTS } from '../data/achievements'
import { CONTESTS, MONTH_MIN_DAYS, RIVALS } from '../data/honors'
import { DAYS_IN_MONTH } from './calendar'
import { createDrink } from './drinks'
import {
  achievementCounts,
  legacyHonors,
  newHonors,
  rivalContestScore,
  rivalMonth,
  rivalReputation,
  scaleReward,
  settleDay,
  type DayContext,
  type HonorState,
} from './honors'
import { starterStaff } from './interview'
import { DEFAULT_MIX } from './mixing'
import type { DayRecord } from './report'
import { appendRecord } from './report'
import { parseSave, toSave } from './save'
import { newGame } from './run'

const base = (over: Partial<DayRecord> = {}): Omit<DayRecord, 'dayIndex' | 'monthIndex'> => ({
  month: 1, day: 1, weekday: 1, weather: 'sunny',
  visitors: 100, cups: 80, revenue: 3000, cost: 900, profit: 2100, salary: 60, rent: 50, net: 1990, margin: 0.7, averageScore: 7.5,
  abandoned: 2, noBuy: 3, perDrink: { d1: { name: '紅茶', cups: 80, revenue: 3000, scoreSum: 600 } },
  complaints: 0, clean: 80, iceCups: 60, iceScore: 450, hotCups: 20, hotScore: 150, ...over,
})

/** 從 startMonth 起，連續營業 months 個完整月份。 */
function play(months: number, startMonth = 1, over: Partial<DayRecord> | ((k: number) => Partial<DayRecord>) = {}): DayRecord[] {
  let h: DayRecord[] = []
  for (let k = 0; k < months; k++) {
    const month = ((startMonth - 1 + k) % 12) + 1
    for (let day = 1; day <= DAYS_IN_MONTH[month - 1]; day++) {
      h = appendRecord(h, base({ month, day, ...(typeof over === 'function' ? over(k) : over) }))
    }
  }
  return h
}

const ctx = (history: DayRecord[], over: Partial<DayContext> = {}): DayContext => ({
  districtId: 'residential', history, drinks: [], staff: starterStaff(), level: 1, fame: 10, reputation: 20, bookSize: 0, ...over,
})

/** 一天一天結算，回傳最後狀態與每次的結果。 */
function run(history: DayRecord[], over: Partial<DayContext> = {}, start: HonorState = newHonors()) {
  let h = start
  const reports = []
  const notes: string[] = []
  let cash = 0
  for (let i = 1; i <= history.length; i++) {
    const r = settleDay(h, ctx(history.slice(0, i), over))
    h = r.honors
    cash += r.reward.cash
    notes.push(...r.notes)
    if (r.report) reports.push(r.report)
  }
  return { h, reports, notes, cash }
}

describe('對手店', () => {
  it('同一個月永遠一樣，且逐月成長但有上限', () => {
    expect(rivalMonth('residential', 3, 3)).toEqual(rivalMonth('residential', 3, 3))
    expect(rivalMonth('residential', 24, 6).revenue).toBeGreaterThan(rivalMonth('residential', 1, 6).revenue)
    const r = RIVALS.residential
    expect(rivalMonth('residential', 999, 7).revenue).toBeLessThanOrEqual(r.maxRevenue * 1.2)
    expect(rivalReputation('residential', 999)).toBe(r.maxRep)
  })
  it('比賽分數有上限', () => {
    for (const c of CONTESTS) expect(rivalContestScore(c, 99)).toBeLessThanOrEqual(c.rival.max + c.rival.noise)
  })
})

describe('月排行', () => {
  it('月底最後一天才結算；營業額高於對手為第一，並累計連霸', () => {
    const h = play(3, 1, { revenue: 9e6 / 31, cups: 200 }) // 月營收遠高於對手
    const partial = run(h.slice(0, 30))
    expect(partial.h.boards).toHaveLength(0)
    const r = run(h)
    expect(r.h.boards.map((b) => b.rank)).toEqual([1, 1, 1])
    expect(r.h.streak).toBe(3)
    expect(r.h.unlocked.rank_first).toBeDefined()
    expect(r.h.unlocked.rank_streak_3).toBeDefined()
    expect(r.cash).toBeGreaterThan(0)
  })
  it('輸給對手第二名，連霸歸零；零碎月份（天數太少）不排行', () => {
    const lose = run(play(2, 1, { revenue: 10, cups: 1 }))
    expect(lose.h.boards.map((b) => b.rank)).toEqual([2, 2])
    expect(lose.h.streak).toBe(0)
    const short = play(1).slice(0, MONTH_MIN_DAYS - 1)
    const tail = [...short, ...short.slice(0, 1).map((r) => ({ ...r, dayIndex: short.length + 1, monthIndex: 2, month: 2, day: 1 }))]
    expect(run(tail).h.boards).toHaveLength(0)
  })
  it('不重複結算同一個月', () => {
    const h = play(1)
    const r = run(h)
    const again = settleDay(r.h, ctx(h))
    expect(again.honors.boards).toHaveLength(1)
    expect(again.report).toBeNull()
  })
  it('零客訴月需要天數、杯數都夠且沒有客訴', () => {
    expect(run(play(1)).h.zeroMonths).toBe(1)
    expect(run(play(1, 1, (k) => ({ complaints: k === 0 ? 1 : 0 }))).h.zeroMonths).toBe(0)
    expect(run(play(1, 1, { cups: 1 })).h.zeroMonths).toBe(0)
  })
})

describe('比賽與年度獎', () => {
  it('夏季冰飲賽：8 月底結算，分數高於對手為冠軍', () => {
    const h = play(8, 1, { iceCups: 80, iceScore: 760 }) // 冰飲平均 9.5 分
    const r = run(h)
    const res = r.h.results.find((x) => x.id === 'summer_ice')
    expect(res?.won).toBe(true)
    expect(res?.stamp.month).toBe(8)
    expect(r.h.unlocked.win_summer_ice).toBeDefined()
  })
  it('冰飲賣不到門檻不參賽，並說明原因', () => {
    const r = run(play(8, 1, { iceCups: 1, iceScore: 5 }))
    expect(r.h.results.some((x) => x.id === 'summer_ice')).toBe(false)
    expect(r.reports.some((p) => p.absent.some((t) => t.includes('夏季冰飲賽')))).toBe(true)
  })
  it('冬季熱飲賽跨年（12、1、2 月）在 2 月底結算', () => {
    const r = run(play(3, 12, { hotCups: 80, hotScore: 780 }))
    const res = r.h.results.find((x) => x.id === 'winter_hot')
    expect(res?.won).toBe(true)
    expect(res?.stamp.month).toBe(2)
  })
  it('衛生評鑑看清潔度，服務評選看放棄率', () => {
    const good = run(play(5, 1, { clean: 98, abandoned: 0, complaints: 0, averageScore: 9 }))
    expect(good.h.results.find((x) => x.id === 'hygiene')?.won).toBe(true)
    expect(good.h.results.find((x) => x.id === 'service')?.won).toBe(true)
    const bad = run(play(5, 1, { clean: 20, abandoned: 60, complaints: 5, averageScore: 4 }))
    expect(bad.h.results.find((x) => x.id === 'hygiene')?.won).toBe(false)
    expect(bad.h.results.find((x) => x.id === 'service')?.won).toBe(false)
  })
  it('創意飲料賽要有得過創意獎的飲料才能參賽', () => {
    const r = run(play(10))
    expect(r.h.results.some((x) => x.id === 'creative')).toBe(false)
    expect(r.reports.some((p) => p.absent.some((t) => t.includes('創意飲料賽')))).toBe(true)
  })
  it('年度獎：12 月底頒發人氣飲料獎；營業天數不夠則不頒', () => {
    const full = run(play(12, 1, { revenue: 9e6 / 31, cups: 200 }), { fame: 400, reputation: 80 })
    const ids = full.h.results.filter((x) => x.kind === 'annual').map((x) => x.id)
    expect(ids).toContain('popular')
    expect(ids).toContain('bestShop')
    expect(full.h.results.find((x) => x.id === 'bestShop')?.won).toBe(true)
    expect(full.h.unlocked.win_best_shop).toBeDefined()
    const short = run(play(4, 9, { revenue: 9e6 / 31, cups: 200 }))
    expect(short.h.results.some((x) => x.kind === 'annual')).toBe(false)
  })
})

describe('創意獎與成就', () => {
  const d = (id: string, over = {}) => ({ ...createDrink(id, id, 50, { ...DEFAULT_MIX }), ...over })
  it('創意條件沒全部符合就不給獎；已領過的不重複', () => {
    const r = settleDay(newHonors(), ctx(play(1).slice(0, 1), { drinks: [d('d1', { ratingSum: 100, ratingCount: 10 })] }))
    expect(r.honors.creativeDrinks).toEqual([])
  })
  it('重大事件只記一次種類，並解鎖成就', () => {
    const h = play(1).slice(0, 3)
    let s = settleDay(newHonors(), ctx(h.slice(0, 1), { majorHit: 'fire' })).honors
    s = settleDay(s, ctx(h.slice(0, 2), { majorHit: 'fire' })).honors
    expect(s.majorKinds).toEqual(['fire'])
    expect(s.unlocked.major_1).toBeDefined()
    expect(s.unlocked.major_fire).toBeDefined()
  })
  it('里程碑：杯數、營業額、口碑、知名度、配方、員工滿級', () => {
    const h = play(1, 1, { cups: 100, revenue: 4000 })
    const staff = starterStaff().map((s) => ({ ...s, level: 10 }))
    const r = run(h, { reputation: 96, fame: 800, bookSize: 80, staff })
    for (const id of ['cups_1000', 'revenue_100k', 'rep_95', 'fame_700', 'recipes_all', 'staff_max_3']) expect(r.h.unlocked[id], id).toBeDefined()
    expect(r.h.unlocked.cups_20000).toBeUndefined()
  })
  it('成就只記第一次達成的日期；鎖定的成就永遠不會解鎖', () => {
    const r = run(play(1, 1, { revenue: 10 }), { level: 5 })
    const first = r.h.unlocked.cups_100
    expect(first.dayIndex).toBe(2)
    expect(r.h.unlocked.master_residential).toBeUndefined() // 要先有月排行第一
    for (const a of ACHIEVEMENTS.filter((x) => x.locked)) expect(r.h.unlocked[a.id]).toBeUndefined()
    expect(achievementCounts(r.h).open).toBe(ACHIEVEMENTS.filter((a) => !a.locked).length)
  })
  it('住宅區稱霸：LV5 且拿過月排行第一', () => {
    const r = run(play(1, 1, { revenue: 9e6 / 31, cups: 200 }), { level: 5 })
    expect(r.h.unlocked.master_residential).toBeDefined()
  })
  it('成就 id 不重複', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length)
  })
})

describe('獎勵與存檔', () => {
  it('獎勵的金額與知名度依店鋪等級放大，口碑不放大', () => {
    expect(scaleReward({ cash: 100, fame: 10, rep: 1 }, 1)).toEqual({ cash: 100, fame: 10, rep: 1 })
    expect(scaleReward({ cash: 100, fame: 10, rep: 1 }, 5)).toEqual({ cash: 600, fame: 60, rep: 1 })
  })
  it('榮譽紀錄隨存檔保存並通過驗證', () => {
    const g = newGame({ shopName: '測', startMonth: 1, term: 'year' }, () => 0.5)
    const history = play(3, 1, { revenue: 9e6 / 31, cups: 200 })
    g.history = history
    g.honors = run(history).h
    const back = parseSave(JSON.parse(JSON.stringify(toSave(g, 1))))
    expect(back?.honors).toEqual(g.honors)
  })
  it('舊存檔沒有榮譽資料：過去的月份不補算', () => {
    const g = newGame({ shopName: '測', startMonth: 1, term: 'year' }, () => 0.5)
    g.history = play(2)
    const { honors: _h, ...old } = toSave(g, 1)
    const p = parseSave(old)
    expect(p?.honors).toEqual(legacyHonors(g.history))
    expect(p?.honors.settledMonth).toBe(2)
    expect(p?.honors.boards).toEqual([])
  })
  it('壞掉的榮譽資料視為損毀；未知成就 id 被忽略', () => {
    const g = newGame({ shopName: '測', startMonth: 1, term: 'year' }, () => 0.5)
    const s = toSave(g, 1)
    expect(parseSave({ ...s, honors: { ...s.honors, boards: [{ x: 1 }] } })).toBeUndefined()
    const stamp = { dayIndex: 1, month: 1, day: 1 }
    const p = parseSave({ ...s, honors: { ...s.honors, unlocked: { gone_achievement: stamp, cups_100: stamp } } })
    expect(Object.keys(p?.honors.unlocked ?? {})).toEqual(['cups_100'])
  })
})
